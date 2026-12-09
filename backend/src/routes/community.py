from uuid import uuid4
from fastapi import APIRouter, HTTPException
from db import get_db
from models import (
    CommunityActionInput,
    CommunityPost,
    CreateCommunityPostInput,
)

router = APIRouter(prefix="/community", tags=["community"])


@router.get("/posts", response_model=list[CommunityPost])
async def get_community_posts() -> list[CommunityPost]:
    db = get_db()
    # Sort newest first using MongoDB's natural insertion order (_id descending)
    docs = await db["community_posts"].find({}).sort("_id", -1).to_list(length=None)
    posts: list[CommunityPost] = []
    for doc in docs:
        doc.pop("_id", None)
        posts.append(CommunityPost(**doc))
    return posts


@router.post("/posts", response_model=CommunityPost, status_code=201)
async def create_community_post(payload: CreateCommunityPostInput) -> CommunityPost:
    db = get_db()
    created = CommunityPost(
        id=f"post-{uuid4().hex[:8]}",
        type=payload.type,
        title=payload.title,
        description=payload.description,
        quantityLabel=payload.quantityLabel,
        postedBy=payload.postedBy,
        location=payload.location,
        expiresInLabel=payload.expiresInLabel,
        createdAt="Just now",
        status="open",
    )
    await db["community_posts"].insert_one(created.model_dump())
    return created


@router.post("/posts/{post_id}/action", response_model=CommunityPost)
async def act_on_community_post(
    post_id: str,
    payload: CommunityActionInput,
) -> CommunityPost:
    db = get_db()
    col = db["community_posts"]
    doc = await col.find_one({"id": post_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Community post not found")

    doc.pop("_id", None)
    post = CommunityPost(**doc)
    next_status = "claimed" if post.type == "giveaway" else "fulfilled"
    updated = post.model_copy(
        update={
            "status": next_status,
            "claimedBy": payload.actorName,
        }
    )
    await col.replace_one({"id": post_id}, updated.model_dump())
    return updated