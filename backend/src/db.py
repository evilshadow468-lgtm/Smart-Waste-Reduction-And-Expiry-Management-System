from datetime import date, timedelta
from typing import Any
from pymongo.asynchronous.mongo_client import AsyncMongoClient
from config import settings
from models import CommunityPost, PantryItem, UserProfile

_client: AsyncMongoClient[Any] | None = None


def _default_items() -> list[dict[str, Any]]:
    today_str = date.today().isoformat()
    in_2_days = (date.today() + timedelta(days=2)).isoformat()
    return [
        PantryItem(
            id="item-1",
            barcode="8901058851234",
            name="Nandini Curd",
            category="Dairy",
            quantity=1,
            unit="pack",
            storage="fridge",
            expiryDate=in_2_days,
            expirySource="indian_db_fallback",
            isOpened=False,
            estimatedValueInr=24,
            weightKg=0.4,
            addedBy="Vishwas",
        ).model_dump(),
        PantryItem(
            id="item-2",
            name="Cooked Rice",
            category="Cooked Meals",
            quantity=1,
            unit="container",
            storage="fridge",
            expiryDate=today_str,
            expirySource="indian_db_fallback",
            isOpened=True,
            openedDate=today_str,
            estimatedValueInr=40,
            weightKg=0.5,
            addedBy="Ullas",
        ).model_dump(),
    ]


def _default_posts() -> list[dict[str, Any]]:
    return [
        CommunityPost(
            id="post-1",
            type="giveaway",
            title="Extra Chapati & Dal Box",
            description="Freshly packed extra dinner portion from hostel room.",
            quantityLabel="4 rotis + 1 bowl dal",
            postedBy="Ullas",
            location="RNSIT Block B",
            expiresInLabel="Today",
            createdAt="10 mins ago",
            status="open",
        ).model_dump()
    ]


def _default_profile() -> dict[str, Any]:
    return UserProfile(
        id="user-1",
        name="Vishwas L",
        householdName="Subramanyapura Home & Hostel",
        mode="household",
        location="Bengaluru",
        language="en",
        members=[],
        alerts={"threeDaysBefore": True, "oneDayBefore": True, "onExpiryDay": True},
        impactStats={"savedInr": 320, "savedKg": 4.2, "itemsRescued": 9},
    ).model_dump()


async def connect_db() -> None:
    global _client
    if not settings.use_db or not settings.mongo_uri:
        return
    _client = AsyncMongoClient(settings.mongo_uri)
    db = _client[settings.mongo_db_name]
    await _client.admin.command("ping")

    if await db["pantry_items"].count_documents({}) == 0:
        await db["pantry_items"].insert_many(_default_items())

    if await db["community_posts"].count_documents({}) == 0:
        await db["community_posts"].insert_many(_default_posts())

    if await db["profiles"].count_documents({"id": "user-1"}) == 0:
        await db["profiles"].insert_one(_default_profile())


async def close_db() -> None:
    global _client
    if _client is not None:
        await _client.close()
        _client = None


def get_db():
    if _client is None:
        raise RuntimeError("MongoDB client is not initialized")
    return _client[settings.mongo_db_name]