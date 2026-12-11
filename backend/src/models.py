from typing import Literal
from pydantic import BaseModel, Field

StorageType = Literal["fridge", "pantry", "freezer"]
AccountMode = Literal["household", "hostel", "bulk_canteen"]
UserRole = Literal["user", "orphanage"]
VerificationStatus = Literal["not_required", "pending", "verified", "rejected"]
ExpirySource = Literal["ocr", "manual", "indian_db_fallback"]
SupportedLanguage = Literal["en", "kn", "hi"]
PostType = Literal["giveaway", "request"]
PostStatus = Literal["open", "claimed", "fulfilled"]


class PantryItem(BaseModel):
    id: str
    userId: str | None = None
    barcode: str | None = None
    name: str
    category: str
    quantity: float
    unit: str
    storage: StorageType
    expiryDate: str
    originalExpiryDate: str | None = None
    expirySource: ExpirySource
    isOpened: bool = False
    openedDate: str | None = None
    estimatedValueInr: float
    weightKg: float
    batchCode: str | None = None
    addedBy: str


class UpsertPantryInput(BaseModel):
    id: str | None = None
    userId: str | None = None
    barcode: str | None = None
    name: str
    category: str
    quantity: float
    unit: str
    storage: StorageType
    expiryDate: str
    originalExpiryDate: str | None = None
    expirySource: ExpirySource
    isOpened: bool | None = False
    openedDate: str | None = None
    estimatedValueInr: float
    weightKg: float
    batchCode: str | None = None
    addedBy: str


class BarcodeCatalogMatch(BaseModel):
    barcode: str
    name: str
    category: str
    defaultUnit: str
    defaultStorage: StorageType
    estimatedValueInr: float
    weightKg: float
    defaultShelfLifeDays: int


class BarcodeLookupResult(BaseModel):
    catalogMatch: BarcodeCatalogMatch | None = None
    existingItem: PantryItem | None = None


class UpsertResult(BaseModel):
    item: PantryItem
    merged: bool


class CommunityPost(BaseModel):
    id: str
    userId: str | None = None
    sourceItemId: str | None = None
    type: PostType
    title: str
    description: str
    quantityLabel: str
    postedBy: str
    postedByRole: UserRole = "user"
    postedByVerificationStatus: VerificationStatus = "not_required"
    isPriorityOrphanage: bool = False
    contactNumber: str = ""
    location: str = ""
    expiresInLabel: str | None = None
    createdAt: str
    status: PostStatus = "open"
    claimedBy: str | None = None
    claimedByUserId: str | None = None
    claimedByRole: UserRole | None = None
    claimedByOrphanageName: str | None = None


class CreateCommunityPostInput(BaseModel):
    sourceItemId: str | None = None
    type: PostType
    title: str
    description: str
    quantityLabel: str
    postedBy: str
    contactNumber: str = ""
    location: str = ""
    expiresInLabel: str | None = None


class CommunityActionInput(BaseModel):
    actorName: str


class AlertPreferences(BaseModel):
    threeDaysBefore: bool = True
    oneDayBefore: bool = True
    onExpiryDay: bool = True


class SharedMember(BaseModel):
    id: str
    name: str
    role: str
    initials: str


class ImpactStats(BaseModel):
    savedInr: float = 0
    savedKg: float = 0
    itemsRescued: int = 0


class UserProfile(BaseModel):
    id: str
    name: str
    householdName: str
    mode: AccountMode = "household"
    role: UserRole = "user"
    verificationStatus: VerificationStatus = "not_required"
    phone: str | None = None
    orphanageName: str | None = None
    registrationNumber: str | None = None
    contactPerson: str | None = None
    address: str | None = None
    city: str | None = None
    proofDocumentUrl: str | None = None
    proofDocumentName: str | None = None
    location: str
    language: SupportedLanguage = "en"
    members: list[SharedMember] = Field(default_factory=list)
    alerts: AlertPreferences = Field(default_factory=AlertPreferences)
    impactStats: ImpactStats = Field(default_factory=ImpactStats)


class UserProfilePatch(BaseModel):
    name: str | None = None
    householdName: str | None = None
    mode: AccountMode | None = None
    role: UserRole | None = None
    verificationStatus: VerificationStatus | None = None
    phone: str | None = None
    orphanageName: str | None = None
    registrationNumber: str | None = None
    contactPerson: str | None = None
    address: str | None = None
    city: str | None = None
    proofDocumentUrl: str | None = None
    proofDocumentName: str | None = None
    location: str | None = None
    language: SupportedLanguage | None = None
    members: list[SharedMember] | None = None
    alerts: AlertPreferences | None = None
    impactStats: ImpactStats | None = None


class SignupInput(BaseModel):
    name: str
    email: str
    password: str
    phone: str
    mode: AccountMode = "household"
    role: UserRole = "user"
    householdName: str | None = None
    location: str = "Bengaluru"
    orphanageName: str | None = None
    registrationNumber: str | None = None
    contactPerson: str | None = None
    address: str | None = None
    city: str | None = None
    proofDocumentUrl: str | None = None
    proofDocumentName: str | None = None


class LoginInput(BaseModel):
    email: str
    password: str
    expectedRole: UserRole | None = None


class VerifyOrphanageInput(BaseModel):
    status: VerificationStatus


class AuthUserResponse(BaseModel):
    id: str
    name: str
    email: str
    phone: str = ""
    mode: AccountMode = "household"
    role: UserRole = "user"
    verificationStatus: VerificationStatus = "not_required"
    orphanageName: str | None = None
    registrationNumber: str | None = None
    contactPerson: str | None = None
    address: str | None = None
    city: str | None = None
    proofDocumentUrl: str | None = None
    proofDocumentName: str | None = None
    householdName: str
    location: str