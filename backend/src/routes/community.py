from uuid import uuid4
from fastapi import APIRouter, HTTPException
from db import posts_store
from models import (
    CommunityActionInput,
    CommunityPost,
    CreateCommunityPostInput,
)

router = APIRouter(prefix="/community", tags=["community"])


@router.get("/posts", response_model=list[CommunityPost])
async def get_community_posts() -> list[CommunityPost]:
    return posts_store


@router.post("/posts", response_model=CommunityPost, status_code=201)
async def create_community_post(payload: CreateCommunityPostInput) -> CommunityPost:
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
    posts_store.insert(0, created)
    return created


@router.post("/posts/{post_id}/action", response_model=CommunityPost)
async def act_on_community_post(
    post_id: str,
    payload: CommunityActionInput,
) -> CommunityPost:
    for idx, post in enumerate(posts_store):
        if post.id == post_id:
            next_status = "claimed" if post.type == "giveaway" else "fulfilled"
            updated = post.model_copy(
                update={
                    "status": next_status,
                    "claimedBy": payload.actorName,
                }
            )
            posts_store[idx] = updated
            return updated

    raise HTTPException(status_code=404, detail="Community post not found")