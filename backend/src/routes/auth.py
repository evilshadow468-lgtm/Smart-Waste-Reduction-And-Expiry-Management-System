import hashlib
import uuid
from fastapi import APIRouter, HTTPException
from db import get_db
from models import AuthUserResponse, LoginInput, SignupInput

router = APIRouter(prefix="/auth", tags=["auth"])


def _hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def _make_initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return "U"
    return "".join(p[0].upper() for p in parts[:2])


@router.post("/signup", response_model=AuthUserResponse)
async def signup(payload: SignupInput):
    db = get_db()
    users_col = db["users"]
    profiles_col = db["profiles"]

    clean_email = payload.email.strip().lower()
    clean_name = payload.name.strip()
    clean_phone = payload.phone.strip()
    if not clean_name or not clean_email or len(payload.password) < 4 or not clean_phone:
        raise HTTPException(
            status_code=400,
            detail="Name, email, contact number, and password (min 4 characters) are required.",
        )

    existing = await users_col.find_one({"email": clean_email})
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user_id = f"user-{uuid.uuid4().hex[:8]}"
    household_label = (payload.householdName or f"{clean_name}'s Space").strip()

    user_doc = {
        "id": user_id,
        "name": clean_name,
        "email": clean_email,
        "phone": clean_phone,
        "passwordHash": _hash_password(payload.password),
        "mode": payload.mode,
        "householdName": household_label,
        "location": payload.location.strip() or "Bengaluru",
    }
    await users_col.insert_one(user_doc)

    profile_doc = {
        "id": user_id,
        "name": clean_name,
        "householdName": household_label,
        "mode": payload.mode,
        "location": user_doc["location"],
        "language": "en",
        "members": [
            {
                "id": f"m-{uuid.uuid4().hex[:6]}",
                "name": clean_name,
                "role": "Owner",
                "initials": _make_initials(clean_name),
            }
        ],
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
    await profiles_col.update_one({"id": user_id}, {"$setOnInsert": profile_doc}, upsert=True)

    return AuthUserResponse(
        id=user_id,
        name=clean_name,
        email=clean_email,
        phone=clean_phone,
        mode=payload.mode,
        householdName=household_label,
        location=user_doc["location"],
    )


@router.post("/login", response_model=AuthUserResponse)
async def login(payload: LoginInput):
    db = get_db()
    users_col = db["users"]
    profiles_col = db["profiles"]

    clean_email = payload.email.strip().lower()
    user = await users_col.find_one(
        {"email": clean_email, "passwordHash": _hash_password(payload.password)}
    )
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    user_id = user["id"]
    clean_name = user["name"]
    clean_phone = user.get("phone") or ""
    mode = user.get("mode", "household")
    household_label = user.get("householdName") or f"{clean_name}'s Space"
    location = user.get("location") or "Bengaluru"

    await profiles_col.update_one(
        {"id": user_id},
        {
            "$setOnInsert": {
                "id": user_id,
                "name": clean_name,
                "householdName": household_label,
                "mode": mode,
                "location": location,
                "language": "en",
                "members": [
                    {
                        "id": f"m-{uuid.uuid4().hex[:6]}",
                        "name": clean_name,
                        "role": "Owner",
                        "initials": _make_initials(clean_name),
                    }
                ],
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
        },
        upsert=True,
    )

    return AuthUserResponse(
        id=user_id,
        name=clean_name,
        email=clean_email,
        phone=clean_phone,
        mode=mode,
        householdName=household_label,
        location=location,
    )