from datetime import date, datetime, timedelta
import uuid
from fastapi import APIRouter, Header, HTTPException, Query
from db import get_db
from models import BarcodeLookupResult, PantryItem, UpsertPantryInput, UpsertResult
from services.barcode_service import lookup_barcode_details

router = APIRouter(prefix="/pantry", tags=["pantry"])


def _resolve_user_id(x_user_id: str | None) -> str:
    clean = (x_user_id or "").strip()
    return clean if clean else "user-1"


def _user_filter(user_id: str) -> dict:
    if user_id == "user-1":
        return {
            "$or": [
                {"userId": "user-1"},
                {"userId": None},
                {"userId": {"$exists": False}},
            ]
        }
    return {"userId": user_id}


def _compute_shortened_opened_expiry(item: dict) -> str:
    try:
        exp = date.fromisoformat(item["expiryDate"])
        remaining_days = (exp - date.today()).days
    except Exception:
        return item["expiryDate"]

    if remaining_days <= 1:
        return item["expiryDate"]

    storage = item.get("storage", "pantry")
    fallback_cap = (
        max(2, int(remaining_days * 0.6))
        if storage == "freezer"
        else max(1, min(3, (remaining_days + 1) // 2))
    )
    target_days = min(remaining_days, fallback_cap)
    return (date.today() + timedelta(days=target_days)).isoformat()


@router.get("/items", response_model=list[PantryItem])
async def list_pantry_items(
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    user_id = _resolve_user_id(x_user_id)
    cursor = db["pantry_items"].find(_user_filter(user_id)).sort("expiryDate", 1)
    items: list[PantryItem] = []
    async for doc in cursor:
        doc.pop("_id", None)
        items.append(PantryItem(**doc))
    return items


@router.get("/barcode-lookup", response_model=BarcodeLookupResult)
async def barcode_lookup(barcode: str = Query(..., min_length=1)):
    return await lookup_barcode_details(barcode)


@router.post("/items", response_model=UpsertResult)
async def upsert_pantry_item(
    payload: UpsertPantryInput,
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    col = db["pantry_items"]
    user_id = _resolve_user_id(x_user_id)
    base_filter = _user_filter(user_id)

    # Direct edit by explicit id
    if payload.id:
        existing_by_id = await col.find_one({"id": payload.id, **base_filter})
        if existing_by_id:
            updated_doc = {
                **existing_by_id,
                **payload.model_dump(exclude_none=True),
                "id": payload.id,
                "userId": user_id,
            }
            updated_doc.pop("_id", None)
            await col.replace_one({"id": payload.id}, updated_doc)
            return UpsertResult(item=PantryItem(**updated_doc), merged=False)

    # Merge check by barcode or exact case-insensitive name within user's pantry
    existing = None
    clean_barcode = (payload.barcode or "").strip()
    if clean_barcode:
        existing = await col.find_one({"barcode": clean_barcode, **base_filter})

    if not existing and payload.name.strip():
        existing = await col.find_one(
            {
                "name": {"$regex": f"^{payload.name.strip()}$", "$options": "i"},
                **base_filter,
            }
        )

    if existing:
        earliest_expiry = (
            payload.expiryDate
            if payload.expiryDate < existing["expiryDate"]
            else existing["expiryDate"]
        )
        updated_doc = {
            **existing,
            "userId": user_id,
            "quantity": round(float(existing["quantity"]) + float(payload.quantity), 2),
            "estimatedValueInr": round(
                float(existing["estimatedValueInr"]) + float(payload.estimatedValueInr)
            ),
            "weightKg": round(float(existing["weightKg"]) + float(payload.weightKg), 2),
            "expiryDate": earliest_expiry,
            "expirySource": payload.expirySource,
            "storage": payload.storage,
            "batchCode": payload.batchCode or existing.get("batchCode"),
            "addedBy": payload.addedBy or existing.get("addedBy", "User"),
        }
        updated_doc.pop("_id", None)
        await col.replace_one({"id": existing["id"]}, updated_doc)
        return UpsertResult(item=PantryItem(**updated_doc), merged=True)

    new_doc = {
        "id": f"item-{uuid.uuid4().hex[:8]}",
        "userId": user_id,
        "barcode": clean_barcode or None,
        "name": payload.name.strip(),
        "category": payload.category,
        "quantity": payload.quantity,
        "unit": payload.unit,
        "storage": payload.storage,
        "expiryDate": payload.expiryDate,
        "originalExpiryDate": payload.originalExpiryDate,
        "expirySource": payload.expirySource,
        "isOpened": bool(payload.isOpened),
        "openedDate": (
            payload.openedDate or datetime.utcnow().date().isoformat()
            if payload.isOpened
            else None
        ),
        "estimatedValueInr": payload.estimatedValueInr,
        "weightKg": payload.weightKg,
        "batchCode": (payload.batchCode or "").strip() or None,
        "addedBy": payload.addedBy,
    }
    await col.insert_one(dict(new_doc))
    return UpsertResult(item=PantryItem(**new_doc), merged=False)


@router.patch("/items/{item_id}/toggle-opened", response_model=PantryItem)
async def toggle_item_opened(
    item_id: str,
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    col = db["pantry_items"]
    user_id = _resolve_user_id(x_user_id)

    doc = await col.find_one({"id": item_id, **_user_filter(user_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="Pantry item not found")

    currently_opened = bool(doc.get("isOpened", False))
    if not currently_opened:
        saved_original = doc.get("originalExpiryDate") or doc["expiryDate"]
        doc["originalExpiryDate"] = saved_original
        doc["isOpened"] = True
        doc["openedDate"] = date.today().isoformat()
        doc["expiryDate"] = _compute_shortened_opened_expiry(
            {**doc, "expiryDate": saved_original}
        )
    else:
        restored_expiry = doc.get("originalExpiryDate") or doc["expiryDate"]
        doc["expiryDate"] = restored_expiry
        doc["originalExpiryDate"] = None
        doc["isOpened"] = False
        doc["openedDate"] = None

    doc.pop("_id", None)
    await col.replace_one({"id": item_id}, doc)
    return PantryItem(**doc)


@router.post("/items/{item_id}/consume")
async def consume_item(
    item_id: str,
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    pantry_col = db["pantry_items"]
    profiles_col = db["profiles"]
    user_id = _resolve_user_id(x_user_id)

    doc = await pantry_col.find_one({"id": item_id, **_user_filter(user_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="Pantry item not found")

    await pantry_col.delete_one({"id": item_id})

    saved_inr = float(doc.get("estimatedValueInr", 0))
    saved_kg = float(doc.get("weightKg", 0))
    await profiles_col.update_one(
        {"id": user_id},
        {
            "$inc": {
                "impactStats.savedInr": saved_inr,
                "impactStats.savedKg": saved_kg,
                "impactStats.itemsRescued": 1,
            }
        },
        upsert=True,
    )
    return {"status": "ok"}