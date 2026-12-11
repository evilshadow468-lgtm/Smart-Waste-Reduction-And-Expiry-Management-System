from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Header, HTTPException, Query
from db import get_db
from models import (
    BarcodeLookupResult,
    PantryItem,
    UpsertPantryInput,
    UpsertResult,
)
from services.barcode_service import lookup_barcode_details
from services.expiry_service import compute_shortened_opened_expiry

router = APIRouter(prefix="/pantry", tags=["pantry"])


def _resolve_user_id(x_user_id: str | None) -> str:
    clean = (x_user_id or "").strip()
    return clean if clean else "user-1"


@router.get("/items", response_model=list[PantryItem])
async def list_pantry_items(
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    user_id = _resolve_user_id(x_user_id)
    cursor = db["pantry_items"].find({"userId": user_id})
    items: list[PantryItem] = []
    async for doc in cursor:
        doc.pop("_id", None)
        items.append(PantryItem(**doc))
    return items


@router.get("/barcode-lookup", response_model=BarcodeLookupResult)
async def barcode_lookup(
    barcode: str = Query(..., min_length=1),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    user_id = _resolve_user_id(x_user_id)
    clean_code = barcode.strip()

    result = await lookup_barcode_details(clean_code)
    if result.existingItem and result.existingItem.userId and result.existingItem.userId != user_id:
        user_doc = await db["pantry_items"].find_one(
            {"userId": user_id, "barcode": clean_code}
        )
        if user_doc:
            user_doc.pop("_id", None)
            result.existingItem = PantryItem(**user_doc)
        else:
            result.existingItem = None

    return result


@router.post("/items", response_model=UpsertResult)
async def upsert_pantry_item(
    payload: UpsertPantryInput,
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    col = db["pantry_items"]
    user_id = _resolve_user_id(x_user_id)
    clean_name = payload.name.strip()
    clean_barcode = payload.barcode.strip() if payload.barcode else None

    if payload.id:
        existing = await col.find_one({"id": payload.id, "userId": user_id})
        if existing:
            updated_doc = {
                **existing,
                "name": clean_name,
                "category": payload.category,
                "quantity": payload.quantity,
                "unit": payload.unit,
                "storage": payload.storage,
                "expiryDate": payload.expiryDate,
                "originalExpiryDate": payload.originalExpiryDate,
                "expirySource": payload.expirySource,
                "isOpened": bool(payload.isOpened),
                "openedDate": payload.openedDate,
                "estimatedValueInr": payload.estimatedValueInr,
                "weightKg": payload.weightKg,
                "batchCode": payload.batchCode.strip() if payload.batchCode else None,
                "addedBy": payload.addedBy or existing.get("addedBy", "User"),
            }
            updated_doc.pop("_id", None)
            await col.replace_one({"id": existing["id"], "userId": user_id}, updated_doc)
            return UpsertResult(item=PantryItem(**updated_doc), merged=False)

    new_id = payload.id or f"item-{uuid.uuid4().hex[:8]}"
    is_opened = bool(payload.isOpened)
    doc = {
        "id": new_id,
        "userId": user_id,
        "barcode": clean_barcode,
        "name": clean_name,
        "category": payload.category,
        "quantity": payload.quantity,
        "unit": payload.unit,
        "storage": payload.storage,
        "expiryDate": payload.expiryDate,
        "originalExpiryDate": payload.originalExpiryDate,
        "expirySource": payload.expirySource,
        "isOpened": is_opened,
        "openedDate": payload.openedDate
        or (datetime.now(timezone.utc).date().isoformat() if is_opened else None),
        "estimatedValueInr": payload.estimatedValueInr,
        "weightKg": payload.weightKg,
        "batchCode": payload.batchCode.strip() if payload.batchCode else None,
        "addedBy": payload.addedBy,
    }
    await col.insert_one(dict(doc))
    return UpsertResult(item=PantryItem(**doc), merged=False)


@router.delete("/items/{item_id}")
async def delete_pantry_item(
    item_id: str,
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    user_id = _resolve_user_id(x_user_id)
    result = await db["pantry_items"].delete_one({"id": item_id, "userId": user_id})
    if result.deleted_count == 0:
        result = await db["pantry_items"].delete_one({"id": item_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Pantry item not found")
    return {"deleted": True, "id": item_id}


@router.patch("/items/{item_id}/toggle-opened", response_model=PantryItem)
async def toggle_opened(
    item_id: str,
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    col = db["pantry_items"]
    user_id = _resolve_user_id(x_user_id)
    doc = await col.find_one({"id": item_id, "userId": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Pantry item not found")

    currently_opened = bool(doc.get("isOpened", False))
    if not currently_opened:
        doc.pop("_id", None)
        base_item = PantryItem(**doc)
        base_expiry = base_item.originalExpiryDate or base_item.expiryDate
        item_for_calc = base_item.model_copy(update={"expiryDate": base_expiry})
        shortened = compute_shortened_opened_expiry(item_for_calc)
        doc["isOpened"] = True
        doc["openedDate"] = datetime.now(timezone.utc).date().isoformat()
        doc["originalExpiryDate"] = base_expiry
        doc["expiryDate"] = shortened
    else:
        doc["isOpened"] = False
        doc["openedDate"] = None
        if doc.get("originalExpiryDate"):
            doc["expiryDate"] = doc["originalExpiryDate"]
        doc["originalExpiryDate"] = None

    doc.pop("_id", None)
    await col.replace_one({"id": item_id, "userId": user_id}, doc)
    return PantryItem(**doc)


@router.post("/items/{item_id}/consume")
async def consume_item(
    item_id: str,
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    user_id = _resolve_user_id(x_user_id)
    col = db["pantry_items"]
    doc = await col.find_one({"id": item_id, "userId": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Pantry item not found")

    saved_inr = float(doc.get("estimatedValueInr", 0) or 0)
    saved_kg = float(doc.get("weightKg", 0) or 0)

    await col.delete_one({"id": item_id, "userId": user_id})

    profile_doc = await db["profiles"].find_one({"id": user_id})
    current_stats = (profile_doc or {}).get("impactStats") or {
        "savedInr": 0,
        "savedKg": 0,
        "itemsRescued": 0,
    }
    next_stats = {
        "savedInr": round(float(current_stats.get("savedInr", 0)) + saved_inr, 2),
        "savedKg": round(float(current_stats.get("savedKg", 0)) + saved_kg, 2),
        "itemsRescued": int(current_stats.get("itemsRescued", 0)) + 1,
    }
    await db["profiles"].update_one(
        {"id": user_id},
        {"$set": {"impactStats": next_stats}},
        upsert=True,
    )

    return {"consumed": True, "id": item_id, "impactStats": next_stats}