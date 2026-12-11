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
        "role": "user",
        "verificationStatus": "not_required",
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
    user_doc = await db["users"].find_one({"id": user_id})

    if not doc:
        name = user_doc["name"] if user_doc else "Ullas P"
        doc = _default_profile(user_id, name=name)
        if user_doc:
            doc["mode"] = user_doc.get("mode", "household")
            doc["role"] = user_doc.get("role", "user")
            doc["verificationStatus"] = user_doc.get(
                "verificationStatus",
                "pending" if doc["role"] == "orphanage" else "not_required",
            )
            doc["phone"] = user_doc.get("phone")
            doc["orphanageName"] = user_doc.get("orphanageName")
            doc["registrationNumber"] = user_doc.get("registrationNumber")
            doc["contactPerson"] = user_doc.get("contactPerson")
            doc["address"] = user_doc.get("address")
            doc["city"] = user_doc.get("city")
            doc["proofDocumentUrl"] = user_doc.get("proofDocumentUrl")
            doc["proofDocumentName"] = user_doc.get("proofDocumentName")
            doc["householdName"] = user_doc.get("householdName", doc["householdName"])
            doc["location"] = user_doc.get("location", "Bengaluru")
        await profiles_col.insert_one(dict(doc))
    elif user_doc:
        # Backfill role/orphanage fields if profile existed before role update
        if "role" not in doc and user_doc.get("role"):
            doc["role"] = user_doc["role"]
        if "verificationStatus" not in doc and user_doc.get("verificationStatus"):
            doc["verificationStatus"] = user_doc["verificationStatus"]
        for field in (
            "orphanageName",
            "registrationNumber",
            "contactPerson",
            "address",
            "city",
            "phone",
        ):
            if not doc.get(field) and user_doc.get(field):
                doc[field] = user_doc[field]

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
    if existing.get("role") == "orphanage":
        updates.pop("mode", None)

    if updates:
        await profiles_col.update_one({"id": user_id}, {"$set": updates})
        user_sync = {
            k: v
            for k, v in updates.items()
            if k in ("name", "mode", "householdName", "location", "orphanageName")
        }
        if user_sync:
            await db["users"].update_one({"id": user_id}, {"$set": user_sync})

    updated = await profiles_col.find_one({"id": user_id})
    updated.pop("_id", None)
    return UserProfile(**updated)