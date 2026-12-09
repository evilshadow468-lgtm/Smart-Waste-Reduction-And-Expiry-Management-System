from fastapi import APIRouter, HTTPException
from db import get_db
from models import UserProfile, UserProfilePatch

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("", response_model=UserProfile)
async def get_user_profile() -> UserProfile:
    db = get_db()
    doc = await db["profiles"].find_one({"id": "user-1"})
    if not doc:
        raise HTTPException(status_code=404, detail="User profile not found")
    doc.pop("_id", None)
    return UserProfile(**doc)


@router.patch("", response_model=UserProfile)
async def update_user_profile(patch: UserProfilePatch) -> UserProfile:
    db = get_db()
    col = db["profiles"]
    update_data = patch.model_dump(exclude_none=True)

    if update_data:
        await col.update_one({"id": "user-1"}, {"$set": update_data})

    doc = await col.find_one({"id": "user-1"})
    if not doc:
        raise HTTPException(status_code=404, detail="User profile not found")
    doc.pop("_id", None)
    return UserProfile(**doc)