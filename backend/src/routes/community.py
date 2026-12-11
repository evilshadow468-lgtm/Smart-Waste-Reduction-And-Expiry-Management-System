from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Header, HTTPException
from db import get_db
from models import CommunityActionInput, CommunityPost, CreateCommunityPostInput

router = APIRouter(prefix="/community", tags=["community"])

REQUIRE_VERIFIED_ORPHANAGE = False


def _resolve_user_id(x_user_id: str | None) -> str:
    clean = (x_user_id or "").strip()
    return clean if clean else "user-1"


@router.get("/posts", response_model=list[CommunityPost])
async def list_community_posts():
    db = get_db()
    cursor = db["community_posts"].find({}).sort("_id", -1)
    posts: list[CommunityPost] = []
    async for doc in cursor:
        doc.pop("_id", None)
        if not doc.get("contactNumber") and doc.get("location"):
            doc["contactNumber"] = doc["location"]
        posts.append(CommunityPost(**doc))
    return posts


@router.post("/posts", response_model=CommunityPost)
async def create_community_post(
    payload: CreateCommunityPostInput,
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    user_id = _resolve_user_id(x_user_id)

    user_doc = await db["users"].find_one({"id": user_id})
    poster_role = (user_doc.get("role") if user_doc else None) or "user"
    poster_verification = (
        user_doc.get("verificationStatus") if user_doc else None
    ) or ("pending" if poster_role == "orphanage" else "not_required")

    if poster_role != "orphanage" and payload.type == "request":
        raise HTTPException(
            status_code=403,
            detail="Individual accounts can only share surplus giveaways.",
        )

    resolved_poster = (
        (user_doc.get("orphanageName") if poster_role == "orphanage" and user_doc else None)
        or (user_doc.get("name") if user_doc else None)
        or payload.postedBy.strip()
        or "Member"
    )
    resolved_contact = (
        payload.contactNumber.strip()
        or (user_doc.get("phone") if user_doc else "")
        or payload.location.strip()
        or "Not provided"
    )

    doc = {
        "id": f"post-{uuid.uuid4().hex[:8]}",
        "userId": user_id,
        "sourceItemId": payload.sourceItemId,
        "type": payload.type,
        "title": payload.title.strip(),
        "description": payload.description.strip(),
        "quantityLabel": payload.quantityLabel.strip(),
        "postedBy": resolved_poster,
        "postedByRole": poster_role,
        "postedByVerificationStatus": poster_verification,
        "isPriorityOrphanage": poster_role == "orphanage",
        "contactNumber": resolved_contact,
        "location": resolved_contact,
        "expiresInLabel": payload.expiresInLabel,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "status": "open",
        "claimedBy": None,
        "claimedByUserId": None,
        "claimedByRole": None,
        "claimedByOrphanageName": None,
    }
    await db["community_posts"].insert_one(dict(doc))

    if payload.sourceItemId:
        await db["pantry_items"].delete_one({"id": payload.sourceItemId})

    return CommunityPost(**doc)


@router.post("/posts/{post_id}/action", response_model=CommunityPost)
async def act_on_community_post(
    post_id: str,
    payload: CommunityActionInput,
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
):
    db = get_db()
    col = db["community_posts"]
    doc = await col.find_one({"id": post_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Community post not found")

    if doc.get("status", "open") != "open":
        raise HTTPException(status_code=409, detail="This post is no longer open.")

    user_id = _resolve_user_id(x_user_id)
    user_doc = await db["users"].find_one({"id": user_id})
    actor_role = (user_doc.get("role") if user_doc else None) or "user"
    verification_status = (
        user_doc.get("verificationStatus") if user_doc else None
    ) or ("pending" if actor_role == "orphanage" else "not_required")

    if doc.get("type") == "giveaway" and actor_role != "orphanage":
        raise HTTPException(
            status_code=403,
            detail="Only registered orphanage accounts can accept surplus food.",
        )

    if REQUIRE_VERIFIED_ORPHANAGE and doc.get("type") == "giveaway" and verification_status != "verified":
        raise HTTPException(
            status_code=403,
            detail="Orphanage account must be verified before accepting surplus food.",
        )

    actor_label = (
        (user_doc.get("orphanageName") if actor_role == "orphanage" and user_doc else None)
        or (user_doc.get("name") if user_doc else None)
        or payload.actorName.strip()
        or "Member"
    )

    next_status = "claimed" if doc.get("type") == "giveaway" else "fulfilled"
    doc["status"] = next_status
    doc["claimedBy"] = actor_label
    doc["claimedByUserId"] = user_id
    doc["claimedByRole"] = actor_role
    if actor_role == "orphanage":
        doc["claimedByOrphanageName"] = actor_label
    doc.pop("_id", None)
    await col.replace_one({"id": post_id}, doc)
    return CommunityPost(**doc)