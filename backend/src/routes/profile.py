from fastapi import APIRouter, Header
from db import get_db
from models import UserProfile, UserProfilePatch

router = APIRouter(prefix="/profile", tags=["profile"])


def _resolve_user_id(x_user_id: str | None) -> str:
    clean = (x_user_id or "").strip()
    return clean if clean else "user-1"


def _default_profile(user_id: str, name: str = "Ullas P") -> dict:
    return {
        "id": user_id,
        "name": name,
        "householdName": f"{name}'s Space",
        "mode": "household",
        "location": "Bengaluru",
        "language": "en",
        "members": [],
        "alerts": {
            "threeDaysBefore": True,
            "oneDayBefore": True,
            "onExpiryDay": True,
        },
        "impactStats": {
            "savedInr": 0,
            "savedKg": 0,
            "itemsRescued": 0,
        },
    }


@router.get("", response_model=UserProfile)
async def get_profile(
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    user_id = _resolve_user_id(x_user_id)
    profiles_col = db["profiles"]

    doc = await profiles_col.find_one({"id": user_id})
    if not doc:
        user_doc = await db["users"].find_one({"id": user_id})
        name = user_doc["name"] if user_doc else "Ullas P"
        doc = _default_profile(user_id, name=name)
        if user_doc:
            doc["mode"] = user_doc.get("mode", "household")
            doc["householdName"] = user_doc.get("householdName", doc["householdName"])
            doc["location"] = user_doc.get("location", "Bengaluru")
        await profiles_col.insert_one(dict(doc))

    doc.pop("_id", None)
    return UserProfile(**doc)


@router.patch("", response_model=UserProfile)
async def patch_profile(
    patch: UserProfilePatch,
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    user_id = _resolve_user_id(x_user_id)
    profiles_col = db["profiles"]

    existing = await profiles_col.find_one({"id": user_id})
    if not existing:
        existing = _default_profile(user_id)
        await profiles_col.insert_one(dict(existing))

    updates = patch.model_dump(exclude_none=True)
    if updates:
        await profiles_col.update_one({"id": user_id}, {"$set": updates})
        user_sync = {
            k: v
            for k, v in updates.items()
            if k in ("name", "mode", "householdName", "location")
        }
        if user_sync:
            await db["users"].update_one({"id": user_id}, {"$set": user_sync})

    updated = await profiles_col.find_one({"id": user_id})
    updated.pop("_id", None)
    return UserProfile(**updated)