from datetime import date, timedelta
from models import CommunityPost, PantryItem, UserProfile

today_str = date.today().isoformat()
in_2_days = (date.today() + timedelta(days=2)).isoformat()
in_5_days = (date.today() + timedelta(days=5)).isoformat()

items_store: list[PantryItem] = [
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
    ),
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
    ),
]

posts_store: list[CommunityPost] = [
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
    ),
]

profile_store: UserProfile = UserProfile(
    id="user-1",
    name="Vishwas L",
    householdName="Subramanyapura Home & Hostel",
    mode="household",
    location="Bengaluru",
    language="en",
    members=[],
    alerts={"threeDaysBefore": True, "oneDayBefore": True, "onExpiryDay": True},
    impactStats={"savedInr": 320, "savedKg": 4.2, "itemsRescued": 9},
)