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
    estimatedValueInr: int
    defaultWeightKg: float
    quickTip: str


INDIAN_SHELF_LIFE_DB: list[IndianShelfLifeEntry] = [
    {
        "id": "banana",
        "label": "Banana",
        "keywords": ["banana", "elaichi banana", "robusta", "nendra"],
        "category": "Fresh Produce",
        "shelfLifeDays": {"fridge": 4, "pantry": 3, "freezer": 45},
        "openedCapDays": {"fridge": 2, "pantry": 2, "freezer": 30},
        "estimatedValueInr": 40,
        "defaultWeightKg": 0.5,
        "quickTip": "Keep away from ripe apples/tomatoes in pantry to slow ripening.",
    },
    {
        "id": "apple",
        "label": "Apple",
        "keywords": ["apple", "shimla apple", "kashmiri apple"],
        "category": "Fresh Produce",
        "shelfLifeDays": {"fridge": 21, "pantry": 7, "freezer": 60},
        "openedCapDays": {"fridge": 10, "pantry": 4, "freezer": 30},
        "estimatedValueInr": 120,
        "defaultWeightKg": 0.5,
        "quickTip": "Refrigerate in a perforated bag for crispness.",
    },
    {
        "id": "mango",
        "label": "Mango",
        "keywords": ["mango", "alphonso", "kesar", "totapuri", "banganapalli"],
        "category": "Fresh Produce",
        "shelfLifeDays": {"fridge": 7, "pantry": 4, "freezer": 60},
        "openedCapDays": {"fridge": 3, "pantry": 1, "freezer": 45},
        "estimatedValueInr": 150,
        "defaultWeightKg": 0.75,
        "quickTip": "Ripen at room temperature first, then chill.",
    },
    {
        "id": "citrus-grapes",
        "label": "Citrus & Grapes",
        "keywords": [
            "cut fruit",
            "fruit",
            "orange",
            "mosambi",
            "sweet lime",
            "grapes",
            "pomegranate",
            "guava",
            "papaya",
            "watermelon",
            "pineapple",
        ],
        "category": "Fresh Produce",
        "shelfLifeDays": {"fridge": 7, "pantry": 3, "freezer": 45},
        "openedCapDays": {"fridge": 3, "pantry": 1, "freezer": 20},
        "estimatedValueInr": 80,
        "defaultWeightKg": 0.5,
        "quickTip": "Wash only right before eating to avoid moisture spoilage.",
    },
    {
        "id": "leafy-herbs",
        "label": "Leafy Greens (Palak / Coriander)",
        "keywords": [
            "coriander",
            "dhania",
            "curry leaves",
            "palak",
            "spinach",
            "methi",
            "fenugreek",
            "pudina",
            "mint",
            "lettuce",
        ],
        "category": "Fresh Produce",
        "shelfLifeDays": {"fridge": 4, "pantry": 1, "freezer": 30},
        "openedCapDays": {"fridge": 2, "pantry": 1, "freezer": 20},
        "estimatedValueInr": 25,
        "defaultWeightKg": 0.25,
        "quickTip": "Wrap loosely in dry paper/cloth inside an open container.",
    },
    {
        "id": "daily-veg",
        "label": "Tomatoes & Daily Vegetables",
        "keywords": [
            "tomato",
            "onion",
            "potato",
            "bhindi",
            "okra",
            "brinjal",
            "capsicum",
            "carrot",
            "beans",
            "cabbage",
            "cauliflower",
        ],
        "category": "Fresh Produce",
        "shelfLifeDays": {"fridge": 7, "pantry": 4, "freezer": 45},
        "openedCapDays": {"fridge": 3, "pantry": 2, "freezer": 30},
        "estimatedValueInr": 45,
        "defaultWeightKg": 0.5,
        "quickTip": "Store potatoes and onions separately from tomatoes.",
    },
    {
        "id": "medicine-tablets",
        "label": "Medicine Tablets / Capsules",
        "keywords": [
            "tablet",
            "tablets",
            "capsule",
            "capsules",
            "paracetamol",
            "dolo",
            "crocin",
            "azithromycin",
            "ibuprofen",
            "pantoprazole",
            "medicine",
            "strip",
        ],
        "category": "medicine",
        "shelfLifeDays": {"fridge": 180, "pantry": 180, "freezer": 30},
        "openedCapDays": {"fridge": 90, "pantry": 90, "freezer": 15},
        "estimatedValueInr": 65,
        "defaultWeightKg": 0.05,
        "quickTip": "Check the exact printed strip expiry and keep dry.",
    },
    {
        "id": "medicine-syrup",
        "label": "Medicine Syrup / Drops / Ointment",
        "keywords": [
            "syrup",
            "suspension",
            "drops",
            "eye drops",
            "ear drops",
            "ointment",
            "gel",
            "cream",
            "inhaler",
        ],
        "category": "medicine",
        "shelfLifeDays": {"fridge": 90, "pantry": 60, "freezer": 7},
        "openedCapDays": {"fridge": 30, "pantry": 21, "freezer": 7},
        "estimatedValueInr": 95,
        "defaultWeightKg": 0.1,
        "quickTip": "Once opened, syrups and drops usually have a shorter usable window.",
    },
    {
        "id": "curd-dahi",
        "label": "Curd / Dahi",
        "keywords": ["curd", "dahi", "yogurt", "yoghurt", "mosaru", "raita", "chaas", "buttermilk", "lassi"],
        "category": "Dairy",
        "shelfLifeDays": {"fridge": 5, "pantry": 1, "freezer": 30},
        "openedCapDays": {"fridge": 2, "pantry": 1, "freezer": 14},
        "estimatedValueInr": 35,
        "defaultWeightKg": 0.4,
        "quickTip": "Use sour curd for kadhi, raita, or dosa batter fermentation.",
    },
    {
        "id": "milk-paneer",
        "label": "Milk / Paneer",
        "keywords": ["milk", "paneer", "haalu", "doodh", "nandini", "amul", "cheese", "butter", "ghee"],
        "category": "Dairy",
        "shelfLifeDays": {"fridge": 4, "pantry": 1, "freezer": 45},
        "openedCapDays": {"fridge": 2, "pantry": 1, "freezer": 20},
        "estimatedValueInr": 45,
        "defaultWeightKg": 0.5,
        "quickTip": "Simmer milk before use or turn near-expiry milk into fresh paneer/chenna.",
    },
    {
        "id": "idli-dosa-batter",
        "label": "Idli / Dosa Batter",
        "keywords": ["idli", "dosa", "batter", "uttapam", "attu", "fermented"],
        "category": "Fermented Staples",
        "shelfLifeDays": {"fridge": 5, "pantry": 1, "freezer": 21},
        "openedCapDays": {"fridge": 2, "pantry": 1, "freezer": 14},
        "estimatedValueInr": 55,
        "defaultWeightKg": 0.5,
        "quickTip": "Leave headroom in the container as fermentation continues.",
    },
    {
        "id": "cooked-meals",
        "label": "Cooked Meals (Rice / Dal / Curry)",
        "keywords": [
            "cooked rice",
            "rice",
            "anna",
            "chawal",
            "pulao",
            "biryani",
            "dal",
            "sambar",
            "rasam",
            "curry",
            "sabzi",
            "cooked",
            "leftover",
        ],
        "category": "Cooked Meals",
        "shelfLifeDays": {"fridge": 3, "pantry": 1, "freezer": 21},
        "openedCapDays": {"fridge": 2, "pantry": 1, "freezer": 14},
        "estimatedValueInr": 85,
        "defaultWeightKg": 0.5,
        "quickTip": "Cool before refrigerating and reheat thoroughly once.",
    },
    {
        "id": "chapati-roti",
        "label": "Chapati / Roti / Bread",
        "keywords": ["chapati", "roti", "phulka", "paratha", "bhakri", "bread", "pav", "bun", "loaf"],
        "category": "Breads & Grains",
        "shelfLifeDays": {"fridge": 5, "pantry": 2, "freezer": 30},
        "openedCapDays": {"fridge": 3, "pantry": 1, "freezer": 15},
        "estimatedValueInr": 35,
        "defaultWeightKg": 0.4,
        "quickTip": "Seal tightly in a bag or container to prevent drying out.",
    },
    {
        "id": "frozen-vegetables",
        "label": "Frozen Vegetables (Peas / Corn)",
        "keywords": ["frozen peas", "sweet corn", "frozen veg", "frozen vegetable", "frozen"],
        "category": "Frozen Vegetables",
        "shelfLifeDays": {"fridge": 3, "pantry": 1, "freezer": 90},
        "openedCapDays": {"fridge": 2, "pantry": 1, "freezer": 45},
        "estimatedValueInr": 70,
        "defaultWeightKg": 0.5,
        "quickTip": "Keep frozen continuously; do not refreeze thawed packs.",
    },
    {
        "id": "instant-packaged",
        "label": "Instant & Packaged Foods",
        "keywords": [
            "noodles",
            "maggi",
            "pasta",
            "biscuit",
            "biscuits",
            "chips",
            "namkeen",
            "oats",
            "poha",
            "upma",
            "sauce",
            "pickle",
            "packaged",
            "instant",
        ],
        "category": "Instant & Packaged",
        "shelfLifeDays": {"fridge": 120, "pantry": 90, "freezer": 180},
        "openedCapDays": {"fridge": 30, "pantry": 14, "freezer": 60},
        "estimatedValueInr": 50,
        "defaultWeightKg": 0.25,
        "quickTip": "Move open snacks or dry mixes into airtight containers.",
    },
    {
        "id": "flours-grains",
        "label": "Flours, Rice & Pulses",
        "keywords": [
            "atta",
            "flour",
            "maida",
            "besan",
            "sooji",
            "rava",
            "basmati",
            "moong",
            "toor",
            "chana",
            "rajma",
            "grain",
            "grains",
        ],
        "category": "Flours & Grains",
        "shelfLifeDays": {"fridge": 180, "pantry": 120, "freezer": 240},
        "openedCapDays": {"fridge": 90, "pantry": 60, "freezer": 120},
        "estimatedValueInr": 110,
        "defaultWeightKg": 1.0,
        "quickTip": "Store in airtight bins away from moisture and pests.",
    },
    {
        "id": "others",
        "label": "Pantry Item",
        "keywords": ["other", "others", "misc", "miscellaneous"],
        "category": "Others",
        "shelfLifeDays": {"fridge": 14, "pantry": 30, "freezer": 90},
        "openedCapDays": {"fridge": 5, "pantry": 14, "freezer": 45},
        "estimatedValueInr": 50,
        "defaultWeightKg": 0.3,
        "quickTip": "Verify label instructions for best storage.",
    },
]

DEFAULT_FALLBACK_DAYS: dict[StorageType, int] = {
    "fridge": 5,
    "pantry": 30,
    "freezer": 60,
}

DEFAULT_FALLBACK_VALUE_INR: dict[StorageType, int] = {
    "fridge": 45,
    "pantry": 60,
    "freezer": 80,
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
    estimated_value = (
        match["estimatedValueInr"] if match else DEFAULT_FALLBACK_VALUE_INR[storage]
    )
    weight_kg = match["defaultWeightKg"] if match else 0.5
    return {
        "expiryDate": add_days_to_today(days),
        "shelfLifeDays": days,
        "estimatedValueInr": estimated_value,
        "weightKg": weight_kg,
        "matchedLabel": match["label"] if match else (name.strip() or "Pantry Item"),
        "category": match["category"] if match else "Others",
        "quickTip": (
            match["quickTip"]
            if match
            else "Estimated from storage type; adjust if pack specifies otherwise."
        ),
        "matchedFromDb": bool(match),
    }