from data.indian_shelf_life import (
    add_days_to_today,
    get_days_until_expiry,
    match_indian_shelf_life_entry,
)
from models import PantryItem


def compute_shortened_opened_expiry(item: PantryItem) -> str:
    remaining_days = get_days_until_expiry(item.expiryDate)
    if remaining_days <= 1:
        return item.expiryDate

    db_entry = match_indian_shelf_life_entry(item.name)
    db_opened_cap = db_entry["openedCapDays"].get(item.storage) if db_entry else None

    if item.storage == "freezer":
        fallback_cap = max(2, int(remaining_days * 0.6))
    else:
        fallback_cap = max(1, min(3, (remaining_days + 1) // 2))

    target_days = (
        min(remaining_days, max(1, db_opened_cap))
        if db_opened_cap is not None
        else min(remaining_days, fallback_cap)
    )

    return add_days_to_today(target_days)