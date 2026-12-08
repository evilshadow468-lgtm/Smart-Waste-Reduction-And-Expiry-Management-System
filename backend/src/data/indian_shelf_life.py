from datetime import date, datetime, timedelta
from typing import TypedDict
from models import StorageType


class IndianShelfLifeEntry(TypedDict):
    id: str
    label: str
    keywords: list[str]
    category: str
    shelfLifeDays: dict[StorageType, int]
    openedCapDays: dict[StorageType, int]
    quickTip: str


INDIAN_SHELF_LIFE_DB: list[IndianShelfLifeEntry] = [
    {
        "id": "curd-dahi",
        "label": "Curd / Dahi",
        "keywords": ["curd", "dahi", "yogurt", "mosaru", "raita"],
        "category": "Dairy",
        "shelfLifeDays": {"fridge": 5, "pantry": 1, "freezer": 30},
        "openedCapDays": {"fridge": 3, "pantry": 1, "freezer": 14},
        "quickTip": "Use sour curd for kadhi, raita, or dosa batter fermentation.",
    },
    {
        "id": "idli-dosa-batter",
        "label": "Idli / Dosa Batter",
        "keywords": ["idli", "dosa", "batter", "uttapam", "attu"],
        "category": "Fermented Staples",
        "shelfLifeDays": {"fridge": 4, "pantry": 1, "freezer": 21},
        "openedCapDays": {"fridge": 2, "pantry": 1, "freezer": 14},
        "quickTip": "Add a pinch of cumin & chopped onions for quick crispy uttapam.",
    },
    {
        "id": "cooked-rice",
        "label": "Cooked Rice / Anna",
        "keywords": ["cooked rice", "rice", "anna", "chawal", "pulao", "biryani"],
        "category": "Cooked Meals",
        "shelfLifeDays": {"fridge": 2, "pantry": 0, "freezer": 14},
        "openedCapDays": {"fridge": 1, "pantry": 0, "freezer": 10},
        "quickTip": "Reheat thoroughly and toss into lemon rice, curd rice, or veg fried rice.",
    },
    {
        "id": "chapati-roti",
        "label": "Chapati / Roti",
        "keywords": ["chapati", "roti", "phulka", "paratha", "bhakri"],
        "category": "Breads & Grains",
        "shelfLifeDays": {"fridge": 3, "pantry": 1, "freezer": 30},
        "openedCapDays": {"fridge": 2, "pantry": 1, "freezer": 15},
        "quickTip": "Shred leftover chapatis for masala chapati upma or kothu roti.",
    },
    {
        "id": "milk-paneer",
        "label": "Milk / Paneer",
        "keywords": ["milk", "paneer", "haalu", "doodh", "nandini", "amul"],
        "category": "Dairy",
        "shelfLifeDays": {"fridge": 3, "pantry": 0, "freezer": 45},
        "openedCapDays": {"fridge": 2, "pantry": 0, "freezer": 20},
        "quickTip": "Simmer milk before use or turn near-expiry milk into fresh paneer/chenna.",
    },
    {
        "id": "cut-fruit",
        "label": "Cut Fruit / Papaya / Watermelon",
        "keywords": ["cut fruit", "fruit", "papaya", "watermelon", "mango", "apple", "pineapple"],
        "category": "Fresh Produce",
        "shelfLifeDays": {"fridge": 2, "pantry": 0, "freezer": 30},
        "openedCapDays": {"fridge": 1, "pantry": 0, "freezer": 14},
        "quickTip": "Blend ripe cut fruit into lassi, smoothies, or fruit custard immediately.",
    },
    {
        "id": "cooked-dal-sambar",
        "label": "Cooked Dal / Sambar",
        "keywords": ["dal", "sambar", "rasam", "curry", "sabzi"],
        "category": "Cooked Meals",
        "shelfLifeDays": {"fridge": 3, "pantry": 0, "freezer": 21},
        "openedCapDays": {"fridge": 2, "pantry": 0, "freezer": 14},
        "quickTip": "Bring to a rolling boil before serving; pair with hot steamed rice.",
    },
    {
        "id": "leafy-herbs",
        "label": "Coriander / Curry Leaves / Spinach",
        "keywords": ["coriander", "dhania", "curry leaves", "palak", "spinach", "methi"],
        "category": "Fresh Produce",
        "shelfLifeDays": {"fridge": 5, "pantry": 1, "freezer": 20},
        "openedCapDays": {"fridge": 3, "pantry": 1, "freezer": 15},
        "quickTip": "Grind wilting coriander or mint into green chutney or freeze in ice cubes.",
    },
]

DEFAULT_FALLBACK_DAYS: dict[StorageType, int] = {
    "fridge": 4,
    "pantry": 7,
    "freezer": 30,
}


def format_iso_date(d: date) -> str:
    return d.isoformat()


def add_days_to_today(days: int) -> str:
    return (date.today() + timedelta(days=days)).isoformat()


def get_days_until_expiry(expiry_date_str: str) -> int:
    target = datetime.strptime(expiry_date_str, "%Y-%m-%d").date()
    return (target - date.today()).days


def match_indian_shelf_life_entry(name: str) -> IndianShelfLifeEntry | None:
    normalized = name.strip().lower()
    if not normalized:
        return None
    for entry in INDIAN_SHELF_LIFE_DB:
        if any(kw in normalized for kw in entry["keywords"]):
            return entry
    return None


def estimate_expiry_from_indian_db(name: str, storage: StorageType) -> dict:
    match = match_indian_shelf_life_entry(name)
    days = match["shelfLifeDays"][storage] if match else DEFAULT_FALLBACK_DAYS[storage]
    return {
        "expiryDate": add_days_to_today(days),
        "shelfLifeDays": days,
        "matchedLabel": match["label"] if match else "General Indian Staple",
        "category": match["category"] if match else "Pantry Staples",
        "quickTip": (
            match["quickTip"]
            if match
            else "Store in an airtight container away from moisture and heat."
        ),
        "matchedFromDb": bool(match),
    }