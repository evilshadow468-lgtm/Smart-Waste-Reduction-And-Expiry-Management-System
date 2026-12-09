from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Header, HTTPException
from db import get_db
from models import CommunityActionInput, CommunityPost, CreateCommunityPostInput

router = APIRouter(prefix="/community", tags=["community"])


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
    resolved_poster = (
        (user_doc.get("name") if user_doc else None)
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
        "contactNumber": resolved_contact,
        "location": resolved_contact,
        "expiresInLabel": payload.expiresInLabel,
        "createdAt": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "status": "open",
        "claimedBy": None,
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

    user_id = _resolve_user_id(x_user_id)
    user_doc = await db["users"].find_one({"id": user_id})
    actor = (
        (user_doc.get("name") if user_doc else None)
        or payload.actorName.strip()
        or "Member"
    )

    next_status = "claimed" if doc.get("type") == "giveaway" else "fulfilled"
    doc["status"] = next_status
    doc["claimedBy"] = actor
    doc.pop("_id", None)
    await col.replace_one({"id": post_id}, doc)
    return CommunityPost(**doc)