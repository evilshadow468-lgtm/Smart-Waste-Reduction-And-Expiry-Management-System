from datetime import date
from uuid import uuid4
from fastapi import APIRouter, HTTPException, Query
from db import items_store, profile_store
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
    return items_store


@router.get("/barcode-lookup", response_model=BarcodeLookupResult)
async def barcode_lookup(barcode: str = Query(..., min_length=1)) -> BarcodeLookupResult:
    return await lookup_barcode_details(barcode)


@router.post("/items", response_model=UpsertResult)
async def upsert_item(payload: UpsertPantryInput) -> UpsertResult:
    existing = find_existing_pantry_item(payload.barcode, payload.name)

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
        for idx, current in enumerate(items_store):
            if current.id == existing.id:
                items_store[idx] = updated
                break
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
    items_store.insert(0, created)
    return UpsertResult(item=created, merged=False)


@router.patch("/items/{item_id}/toggle-opened", response_model=PantryItem)
async def toggle_opened(item_id: str) -> PantryItem:
    for idx, item in enumerate(items_store):
        if item.id == item_id:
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
            items_store[idx] = updated
            return updated

    raise HTTPException(status_code=404, detail="Pantry item not found")


@router.post("/items/{item_id}/consume")
async def mark_item_used(item_id: str) -> dict[str, str]:
    for idx, item in enumerate(items_store):
        if item.id == item_id:
            consumed = items_store.pop(idx)
            stats = profile_store.impactStats
            profile_store.impactStats = stats.model_copy(
                update={
                    "savedInr": round(stats.savedInr + consumed.estimatedValueInr, 2),
                    "savedKg": round(stats.savedKg + consumed.weightKg, 2),
                    "itemsRescued": stats.itemsRescued + 1,
                }
            )
            return {"status": "consumed", "id": item_id}

    raise HTTPException(status_code=404, detail="Pantry item not found")