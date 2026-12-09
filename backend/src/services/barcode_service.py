import httpx
from config import settings
from data.indian_shelf_life import estimate_expiry_from_indian_db
from db import get_db
from models import BarcodeCatalogMatch, BarcodeLookupResult, PantryItem, StorageType

FALLBACK_CATALOG: dict[str, BarcodeCatalogMatch] = {
    "8901058851234": BarcodeCatalogMatch(
        barcode="8901058851234",
        name="Nandini Curd",
        category="Dairy",
        defaultUnit="pack",
        defaultStorage="fridge",
        estimatedValueInr=24,
        weightKg=0.4,
        defaultShelfLifeDays=5,
    ),
    "8901491101831": BarcodeCatalogMatch(
        barcode="8901491101831",
        name="Amul Paneer",
        category="Dairy",
        defaultUnit="pack",
        defaultStorage="fridge",
        estimatedValueInr=85,
        weightKg=0.2,
        defaultShelfLifeDays=5,
    ),
    "8901725111014": BarcodeCatalogMatch(
        barcode="8901725111014",
        name="Nandini GoodLife Toned Milk",
        category="Dairy",
        defaultUnit="pack",
        defaultStorage="fridge",
        estimatedValueInr=30,
        weightKg=0.5,
        defaultShelfLifeDays=7,
    ),
}


async def find_existing_pantry_item(barcode: str | None, name: str | None) -> PantryItem | None:
    db = get_db()
    col = db["pantry_items"]

    clean_barcode = (barcode or "").strip()
    if clean_barcode:
        doc = await col.find_one({"barcode": clean_barcode})
        if doc:
            doc.pop("_id", None)
            return PantryItem(**doc)

    clean_name = (name or "").strip()
    if clean_name:
        doc = await col.find_one({"name": {"$regex": f"^{clean_name}$", "$options": "i"}})
        if doc:
            doc.pop("_id", None)
            return PantryItem(**doc)

    return None


async def lookup_barcode_details(barcode: str) -> BarcodeLookupResult:
    clean_code = barcode.strip()
    catalog_match: BarcodeCatalogMatch | None = None

    url = f"{settings.open_food_facts_base_url}/{clean_code}.json"
    headers = {"User-Agent": "AnnapurnaShelf/1.0 (smart-pantry@example.com)"}

    try:
        async with httpx.AsyncClient(timeout=5.0, headers=headers) as client:
            response = await client.get(url)
            if response.status_code == 200:
                payload = response.json()
                if payload.get("status") == 1 and isinstance(payload.get("product"), dict):
                    product = payload["product"]
                    raw_name = (
                        product.get("product_name")
                        or product.get("product_name_en")
                        or product.get("brands")
                        or f"Product {clean_code}"
                    ).strip()
                    storage: StorageType = "fridge"
                    estimate = estimate_expiry_from_indian_db(raw_name, storage)
                    catalog_match = BarcodeCatalogMatch(
                        barcode=clean_code,
                        name=raw_name,
                        category=estimate["category"],
                        defaultUnit="pack",
                        defaultStorage=storage,
                        estimatedValueInr=50,
                        weightKg=0.25,
                        defaultShelfLifeDays=estimate["shelfLifeDays"],
                    )
    except httpx.HTTPError:
        catalog_match = None

    if catalog_match is None:
        catalog_match = FALLBACK_CATALOG.get(clean_code)

    existing_item = await find_existing_pantry_item(
        clean_code,
        catalog_match.name if catalog_match else None,
    )

    return BarcodeLookupResult(
        catalogMatch=catalog_match,
        existingItem=existing_item,
    )