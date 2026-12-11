export type StorageType = 'fridge' | 'pantry' | 'freezer'

export type AccountMode = 'household' | 'hostel' | 'bulk_canteen'

export type UserRole = 'user' | 'orphanage'

export type VerificationStatus =
  | 'not_required'
  | 'pending'
  | 'verified'
  | 'rejected'

export type ExpirySource = 'ocr' | 'manual' | 'indian_db_fallback'

export type SupportedLanguage = 'en' | 'kn' | 'hi'

export type MedicineStorageCondition = 'room_temp' | 'refrigerated'

export const ITEM_CATEGORIES = [
  'Dairy',
  'Fermented Staples',
  'Cooked Meals',
  'Breads & Grains',
  'Fresh Produce',
  'Frozen Vegetables',
  'Instant & Packaged',
  'Flours & Grains',
  'medicine',
  'Others',
] as const

export type ItemCategory = (typeof ITEM_CATEGORIES)[number] | (string & {})

export function isMedicineCategory(category?: string): boolean {
  return (category ?? '').trim().toLowerCase() === 'medicine'
}

export interface PantryItem {
  id: string
  userId?: string
  barcode?: string
  name: string
  category: ItemCategory
  quantity: number
  unit: string
  storage: StorageType
  expiryDate: string
  originalExpiryDate?: string
  expirySource: ExpirySource
  isOpened: boolean
  openedDate?: string
  estimatedValueInr: number
  weightKg: number
  batchCode?: string
  addedBy: string
  dosageOrStrength?: string
  storageCondition?: MedicineStorageCondition
  isPrescription?: boolean
}

export interface CommunityPost {
  id: string
  userId?: string
  sourceItemId?: string
  category?: ItemCategory
  type: 'giveaway' | 'request'
  title: string
  description: string
  quantityLabel: string
  postedBy: string
  postedByRole?: UserRole
  postedByVerificationStatus?: VerificationStatus
  isPriorityOrphanage?: boolean
  contactNumber?: string
  location: string
  expiresInLabel?: string
  createdAt: string
  status: 'open' | 'claimed' | 'fulfilled'
  claimedBy?: string
}

export interface AlertPreferences {
  threeDaysBefore: boolean
  oneDayBefore: boolean
  onExpiryDay: boolean
}

export interface SharedMember {
  id: string
  name: string
  role: string
  initials: string
}

export interface OrphanageVerificationDetails {
  orphanageName?: string
  registrationNumber?: string
  contactPerson?: string
  phone?: string
  address?: string
  city?: string
  proofDocumentUrl?: string
  proofDocumentName?: string
}

export interface UserProfile extends OrphanageVerificationDetails {
  id: string
  name: string
  householdName: string
  mode: AccountMode
  role?: UserRole
  verificationStatus?: VerificationStatus
  location: string
  language: SupportedLanguage
  expiryAlertDays?: number
  members: SharedMember[]
  alerts: AlertPreferences
  impactStats: {
    savedInr: number
    savedKg: number
    itemsRescued: number
  }
}

export interface BarcodeCatalogMatch {
  barcode: string
  name: string
  category: ItemCategory
  defaultUnit: string
  defaultStorage: StorageType
  estimatedValueInr: number
  weightKg: number
  defaultShelfLifeDays: number
}

export interface AuthUser extends OrphanageVerificationDetails {
  id: string
  name: string
  email: string
  phone?: string
  mode: AccountMode
  role?: UserRole
  verificationStatus?: VerificationStatus
  householdName: string
  location: string
}
