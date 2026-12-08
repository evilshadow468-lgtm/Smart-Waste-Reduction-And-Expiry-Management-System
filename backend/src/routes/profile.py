from fastapi import APIRouter
from db import profile_store
from models import UserProfile, UserProfilePatch

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("", response_model=UserProfile)
async def get_user_profile() -> UserProfile:
    return profile_store


@router.patch("", response_model=UserProfile)
async def update_user_profile(patch: UserProfilePatch) -> UserProfile:
    global profile_store
    update_data = patch.model_dump(exclude_none=True)
    profile_store = profile_store.model_copy(update=update_data)
    return profile_store