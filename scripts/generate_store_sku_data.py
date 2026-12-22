import csv
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "src" / "data"
SALES_IN = DATA / "sales-facts.csv"
INVENTORY_IN = DATA / "inventory.csv"
COVERAGE_IN = DATA / "coverage.csv"
STORES_IN = DATA / "stores.csv"
SALES_OUT = DATA / "store-sku-sales.csv"
INVENTORY_OUT = DATA / "store-sku-inventory.csv"

CATEGORIES = ["dresses", "tops", "knitwear", "outerwear", "denim", "footwear", "accessories", "kidswear"]
GENDERS = ["Women", "Men", "Kids", "Unisex"]
SNAPSHOT_DATE = "2026-11-30"


def read_csv(path):
    with path.open(newline="", encoding="utf-8-sig") as file:
        return list(csv.DictReader(file))


def number(row, field):
    return float(row[field])


def allocate_integer(total, weights):
    if not weights:
        return []
    weight_total = sum(weights)
    if weight_total <= 0:
        weights = [1] * len(weights)
        weight_total = len(weights)
    exact = [total * weight / weight_total for weight in weights]
    allocated = [int(value) for value in exact]
    remainder = int(total) - sum(allocated)
    order = sorted(range(len(weights)), key=lambda index: (-(exact[index] - allocated[index]), index))
    for index in order[:remainder]:
        allocated[index] += 1
    return allocated


def fmt(value):
    return f"{value:.8f}".rstrip("0").rstrip(".") or "0"


def write_csv(path, fieldnames, rows):
    with path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=fieldnames, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def main():
    stores = read_csv(STORES_IN)
    source_sales = read_csv(SALES_IN)
    source_inventory = read_csv(INVENTORY_IN)
    coverage_rows = read_csv(COVERAGE_IN)
    month_count = max(int(row["month_index"]) for row in source_sales) + 1
    recent_months = range(max(0, month_count - 3), month_count)
    inventory_by_key = defaultdict(list)
    category_prices = defaultdict(list)
    for row in source_inventory:
        key = (row["category_id"], row["gender"], row["size"])
        inventory_by_key[key].append(row)
        category_prices[row["category_id"]].append((number(row, "price"), number(row, "cost")))

    synthetic = {}
    for row in source_sales:
        key = (
            CATEGORIES[int(row["category_index"])],
            GENDERS[int(row["gender_index"])],
            row["size"],
        )
        if key in inventory_by_key or key in synthetic:
            continue
        category, gender, size = key
        code = "".join(char for char in size.upper() if char.isalnum()) or "ONE"
        sku = f"TL-{category[:3].upper()}-EST-{gender[:1].upper()}-{code}"
        prices = category_prices[category]
        price = sum(item[0] for item in prices) / len(prices)
        cost = sum(item[1] for item in prices) / len(prices)
        synthetic[key] = {
            "id": sku,
            "name": f"Estimated {gender} {category} assortment",
            "colorway": "Assorted",
            "size": size,
            "category_id": category,
            "gender": gender,
            "season": "Core",
            "price": fmt(price),
            "cost": fmt(cost),
            "on_hand": "0",
            "on_order": "0",
            "in_transit": "0",
            "sold_4w": "0",
            "sold_prev_4w": "0",
            "sold_to_date": "0",
            "stores": "0",
            "estimated": "true",
        }
        inventory_by_key[key].append(synthetic[key])

    sku_sales_rows = []
    sku_sales_by_store_month = defaultdict(lambda: defaultdict(float))
    for row in source_sales:
        category = CATEGORIES[int(row["category_index"])]
        gender = GENDERS[int(row["gender_index"])]
        key = (category, gender, row["size"])
        candidates = inventory_by_key[key]
        weights = [
            max(1.0, number(candidate, "sold_to_date"), number(candidate, "sold_4w"))
            for candidate in candidates
        ]
        unit_shares = allocate_integer(int(number(row, "units")), weights)
        share_total = sum(weights)
        store = stores[int(row["store_index"])]
        for index, candidate in enumerate(candidates):
            share = weights[index] / share_total
            units = unit_shares[index]
            sales = number(row, "sales") * share
            cost = number(row, "cost") * share
            markdown = number(row, "markdown") * share
            sku_sales_rows.append({
                "month_index": row["month_index"],
                "store_id": store["id"],
                "country": store["country"],
                "state": store["state"],
                "city": store["city"],
                "store_name": store["name"],
                "sku": candidate["id"],
                "category_id": category,
                "gender": gender,
                "size": row["size"],
                "units": units,
                "sales": fmt(sales),
                "cost": fmt(cost),
                "markdown": fmt(markdown),
                "estimated": "true",
                "allocation_basis": "style_sales_mix",
            })
            sku_sales_by_store_month[(store["id"], candidate["id"], int(row["month_index"]))]["units"] += units

    category_index = {category: index for index, category in enumerate(CATEGORIES)}
    coverage = {
        (row["size"], int(row["store_index"]), int(row["category_index"])): float(row["weeks"])
        for row in coverage_rows
        if row["weeks"].strip()
    }
    inventory_rows = []
    for key, candidates in inventory_by_key.items():
        category, gender, size = key
        for style in candidates:
            sku = style["id"]
            original_store_count = int(float(style.get("stores", 0)))
            store_scores = []
            for store_index, store in enumerate(stores):
                coverage_weeks = coverage.get((size, store_index, category_index[category]), 0.0)
                recent_units = sum(
                    sku_sales_by_store_month[(store["id"], sku, month)]["units"]
                    for month in recent_months
                )
                score = recent_units * max(coverage_weeks, 0.1) if coverage_weeks > 0 else 0.0
                if score > 0:
                    store_scores.append((store_index, score, coverage_weeks))
            if not store_scores:
                store_scores = [(index, float(store["size"]), 0.0) for index, store in enumerate(stores)]
            store_scores.sort(key=lambda item: (-item[1], item[0]))
            if original_store_count > 0:
                store_scores = store_scores[:min(original_store_count, len(store_scores))]
            allocations = {}
            weights = [score for _, score, _ in store_scores]
            for field in ("on_hand", "on_order", "in_transit", "sold_4w", "sold_prev_4w", "sold_to_date"):
                total = int(float(style.get(field, 0)))
                allocations[field] = dict(zip(
                    [index for index, _, _ in store_scores],
                    allocate_integer(total, weights),
                ))
            for store_index, store in enumerate(stores):
                allocated = {field: allocations[field].get(store_index, 0) for field in allocations}
                coverage_weeks = coverage.get((size, store_index, category_index[category]), 0.0)
                demand = allocated["sold_4w"] / 4
                weeks_cover = allocated["on_hand"] / demand if demand > 0 else coverage_weeks
                denominator = allocated["sold_to_date"] + allocated["on_hand"]
                inventory_rows.append({
                    "snapshot_date": SNAPSHOT_DATE,
                    "store_id": store["id"],
                    "country": store["country"],
                    "state": store["state"],
                    "city": store["city"],
                    "store_name": store["name"],
                    "sku": sku,
                    "style_name": style["name"],
                    "colorway": style["colorway"],
                    "category_id": category,
                    "gender": gender,
                    "size": size,
                    "season": style["season"],
                    "retail_price": fmt(number(style, "price")),
                    "cost": fmt(number(style, "cost")),
                    **{field: allocated[field] for field in allocations},
                    "coverage_weeks": fmt(coverage_weeks),
                    "weeks_of_cover": fmt(weeks_cover),
                    "sell_through": fmt(allocated["sold_to_date"] / denominator if denominator else 0),
                    "estimated": "true",
                    "allocation_basis": "coverage_and_recent_sales",
                })

    sales_fields = [
        "month_index", "store_id", "country", "state", "city", "store_name", "sku",
        "category_id", "gender", "size", "units", "sales", "cost", "markdown",
        "estimated", "allocation_basis",
    ]
    inventory_fields = [
        "snapshot_date", "store_id", "country", "state", "city", "store_name", "sku",
        "style_name", "colorway", "category_id", "gender", "size", "season", "retail_price",
        "cost", "on_hand", "on_order", "in_transit", "sold_4w", "sold_prev_4w",
        "sold_to_date", "coverage_weeks", "weeks_of_cover", "sell_through",
        "estimated", "allocation_basis",
    ]
    write_csv(SALES_OUT, sales_fields, sorted(sku_sales_rows, key=lambda row: (int(row["month_index"]), row["store_id"], row["sku"])))
    write_csv(INVENTORY_OUT, inventory_fields, sorted(inventory_rows, key=lambda row: (row["store_id"], row["sku"])))
    print(f"Wrote {len(sku_sales_rows)} estimated store-SKU sales rows and {len(inventory_rows)} estimated store-SKU inventory rows.")


if __name__ == "__main__":
    main()
