import hashlib
import uuid
from fastapi import APIRouter, HTTPException
from db import get_db
from models import (
    AuthUserResponse,
    LoginInput,
    SignupInput,
    VerifyOrphanageInput,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def _make_initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return "U"
    return "".join(p[0].upper() for p in parts[:2])


def _build_auth_response(user_doc: dict) -> AuthUserResponse:
    clean_name = user_doc["name"]
    role = user_doc.get("role", "user")
    verification_status = user_doc.get(
        "verificationStatus",
        "pending" if role == "orphanage" else "not_required",
    )
    return AuthUserResponse(
        id=user_doc["id"],
        name=clean_name,
        email=user_doc["email"],
        phone=user_doc.get("phone") or "",
        mode=user_doc.get("mode", "household"),
        role=role,
        verificationStatus=verification_status,
        orphanageName=user_doc.get("orphanageName"),
        registrationNumber=user_doc.get("registrationNumber"),
        contactPerson=user_doc.get("contactPerson"),
        address=user_doc.get("address"),
        city=user_doc.get("city"),
        proofDocumentUrl=user_doc.get("proofDocumentUrl"),
        proofDocumentName=user_doc.get("proofDocumentName"),
        householdName=user_doc.get("householdName") or f"{clean_name}'s Space",
        location=user_doc.get("location") or "Bengaluru",
    )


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

    role = payload.role
    orphanage_name = (payload.orphanageName or "").strip() or None
    registration_number = (payload.registrationNumber or "").strip() or None
    contact_person = (payload.contactPerson or "").strip() or None
    address = (payload.address or "").strip() or None
    city = (payload.city or "").strip() or None
    proof_url = (payload.proofDocumentUrl or "").strip() or None
    proof_name = (payload.proofDocumentName or "").strip() or None

    if role == "orphanage":
        if (
            not orphanage_name
            or not registration_number
            or not contact_person
            or not address
            or not city
            or (not proof_url and not proof_name)
        ):
            raise HTTPException(
                status_code=400,
                detail="Orphanage name, registration number, contact person, address, city, and proof document are required for orphanage accounts.",
            )

    user_id = f"user-{uuid.uuid4().hex[:8]}"
    effective_mode = "bulk_canteen" if role == "orphanage" else payload.mode
    verification_status = "pending" if role == "orphanage" else "not_required"
    resolved_location = city or (payload.location.strip() or "Bengaluru")
    household_label = (
        payload.householdName
        or (f"{orphanage_name}" if role == "orphanage" and orphanage_name else f"{clean_name}'s Space")
    ).strip()

    user_doc = {
        "id": user_id,
        "name": clean_name,
        "email": clean_email,
        "phone": clean_phone,
        "passwordHash": _hash_password(payload.password),
        "mode": effective_mode,
        "role": role,
        "verificationStatus": verification_status,
        "orphanageName": orphanage_name,
        "registrationNumber": registration_number,
        "contactPerson": contact_person,
        "address": address,
        "city": city,
        "proofDocumentUrl": proof_url,
        "proofDocumentName": proof_name,
        "householdName": household_label,
        "location": resolved_location,
    }
    await users_col.insert_one(user_doc)

    profile_doc = {
        "id": user_id,
        "name": clean_name,
        "householdName": household_label,
        "mode": effective_mode,
        "role": role,
        "verificationStatus": verification_status,
        "phone": clean_phone,
        "orphanageName": orphanage_name,
        "registrationNumber": registration_number,
        "contactPerson": contact_person,
        "address": address,
        "city": city,
        "proofDocumentUrl": proof_url,
        "proofDocumentName": proof_name,
        "location": resolved_location,
        "language": "en",
        "members": [
            {
                "id": f"m-{uuid.uuid4().hex[:6]}",
                "name": contact_person or clean_name,
                "role": "Orphanage Owner" if role == "orphanage" else "Owner",
                "initials": _make_initials(contact_person or clean_name),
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

    return _build_auth_response(user_doc)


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

    user_role = user.get("role", "user")
    if payload.expectedRole and user_role != payload.expectedRole:
        if payload.expectedRole == "orphanage":
            raise HTTPException(
                status_code=403,
                detail="This account is not registered as an orphanage owner.",
            )
        raise HTTPException(
            status_code=403,
            detail="Please use the orphanage login flow for this account.",
        )

    user_id = user["id"]
    clean_name = user["name"]
    mode = user.get("mode", "household")
    household_label = user.get("householdName") or f"{clean_name}'s Space"
    location = user.get("location") or "Bengaluru"
    verification_status = user.get(
        "verificationStatus",
        "pending" if user_role == "orphanage" else "not_required",
    )

    await profiles_col.update_one(
        {"id": user_id},
        {
            "$setOnInsert": {
                "id": user_id,
                "name": clean_name,
                "householdName": household_label,
                "mode": mode,
                "role": user_role,
                "verificationStatus": verification_status,
                "location": location,
                "language": "en",
                "members": [
                    {
                        "id": f"m-{uuid.uuid4().hex[:6]}",
                        "name": clean_name,
                        "role": "Orphanage Owner" if user_role == "orphanage" else "Owner",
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

    return _build_auth_response(user)


@router.patch("/orphanages/{user_id}/verify", response_model=AuthUserResponse)
async def verify_orphanage(user_id: str, payload: VerifyOrphanageInput):
    db = get_db()
    users_col = db["users"]
    profiles_col = db["profiles"]

    user = await users_col.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    if user.get("role") != "orphanage":
        raise HTTPException(status_code=400, detail="Account is not an orphanage account.")

    await users_col.update_one(
        {"id": user_id},
        {"$set": {"verificationStatus": payload.status}},
    )
    await profiles_col.update_one(
        {"id": user_id},
        {"$set": {"verificationStatus": payload.status}},
    )

    updated = await users_col.find_one({"id": user_id})
    return _build_auth_response(updated)