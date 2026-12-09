from datetime import date
from uuid import uuid4
from fastapi import APIRouter, HTTPException, Query
from db import get_db
from models import (
    BarcodeLookupResult,
    PantryItem,
    UpsertPantryInput,
    UpsertResult,
)
from services.barcode_service import find_existing_pantry_item, lookup_barcode_details
from services.expiry_service import compute_shortened_opened_expiry

router = APIRouter(prefix="/pantry", tags=["pantry"])


@router.get("/items", response_model=list[PantryItem])
async def get_items() -> list[PantryItem]:
    db = get_db()
    docs = await db["pantry_items"].find({}).to_list(length=None)
    items: list[PantryItem] = []
    for doc in docs:
        doc.pop("_id", None)
        items.append(PantryItem(**doc))
    return items


@router.get("/barcode-lookup", response_model=BarcodeLookupResult)
async def barcode_lookup(barcode: str = Query(..., min_length=1)) -> BarcodeLookupResult:
    return await lookup_barcode_details(barcode)


@router.post("/items", response_model=UpsertResult)
async def upsert_item(payload: UpsertPantryInput) -> UpsertResult:
    db = get_db()
    col = db["pantry_items"]
    existing = await find_existing_pantry_item(payload.barcode, payload.name)

    if existing:
        earliest_expiry = min(payload.expiryDate, existing.expiryDate)
        updated = existing.model_copy(
            update={
                "quantity": round(existing.quantity + payload.quantity, 2),
                "estimatedValueInr": round(
                    existing.estimatedValueInr + payload.estimatedValueInr
                ),
                "weightKg": round(existing.weightKg + payload.weightKg, 2),
                "expiryDate": earliest_expiry,
                "expirySource": payload.expirySource,
                "storage": payload.storage,
                "batchCode": payload.batchCode or existing.batchCode,
                "addedBy": payload.addedBy or existing.addedBy,
            }
        )
        await col.replace_one({"id": existing.id}, updated.model_dump())
        return UpsertResult(item=updated, merged=True)

    is_opened = bool(payload.isOpened)
    created = PantryItem(
        id=payload.id or f"item-{uuid4().hex[:8]}",
        barcode=payload.barcode.strip() if payload.barcode and payload.barcode.strip() else None,
        name=payload.name.strip(),
        category=payload.category,
        quantity=payload.quantity,
        unit=payload.unit,
        storage=payload.storage,
        expiryDate=payload.expiryDate,
        expirySource=payload.expirySource,
        isOpened=is_opened,
        openedDate=payload.openedDate or (date.today().isoformat() if is_opened else None),
        estimatedValueInr=payload.estimatedValueInr,
        weightKg=payload.weightKg,
        batchCode=payload.batchCode.strip() if payload.batchCode and payload.batchCode.strip() else None,
        addedBy=payload.addedBy,
    )
    await col.insert_one(created.model_dump())
    return UpsertResult(item=created, merged=False)


@router.patch("/items/{item_id}/toggle-opened", response_model=PantryItem)
async def toggle_opened(item_id: str) -> PantryItem:
    db = get_db()
    col = db["pantry_items"]
    doc = await col.find_one({"id": item_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Pantry item not found")

    doc.pop("_id", None)
    item = PantryItem(**doc)
    next_opened = not item.isOpened
    updated = item.model_copy(
        update={
            "isOpened": next_opened,
            "openedDate": date.today().isoformat() if next_opened else None,
            "expiryDate": (
                compute_shortened_opened_expiry(item)
                if next_opened
                else item.expiryDate
            ),
        }
    )
    await col.replace_one({"id": item_id}, updated.model_dump())
    return updated


@router.post("/items/{item_id}/consume")
async def mark_item_used(item_id: str) -> dict[str, str]:
    db = get_db()
    pantry_col = db["pantry_items"]
    doc = await pantry_col.find_one_and_delete({"id": item_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Pantry item not found")

    doc.pop("_id", None)
    consumed = PantryItem(**doc)

    # Atomically increment impactStats on user-1 in MongoDB
    await db["profiles"].update_one(
        {"id": "user-1"},
        {
            "$inc": {
                "impactStats.savedInr": round(consumed.estimatedValueInr, 2),
                "impactStats.savedKg": round(consumed.weightKg, 2),
                "impactStats.itemsRescued": 1,
            }
        },
    )
    return {"status": "consumed", "id": item_id}