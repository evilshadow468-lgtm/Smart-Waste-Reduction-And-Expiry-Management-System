export type StorageType = 'fridge' | 'pantry' | 'freezer'

export type AccountMode = 'household' | 'hostel' | 'bulk_canteen'

export type ExpirySource = 'ocr' | 'manual' | 'indian_db_fallback'

export type SupportedLanguage = 'en' | 'kn' | 'hi'

export interface PantryItem {
  id: string
  userId?: string
  barcode?: string
  name: string
  category: string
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
}

export interface CommunityPost {
  id: string
  userId?: string
  sourceItemId?: string
  type: 'giveaway' | 'request'
  title: string
  description: string
  quantityLabel: string
  postedBy: string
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

export interface UserProfile {
  id: string
  name: string
  householdName: string
  mode: AccountMode
  location: string
  language: SupportedLanguage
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
  category: string
  defaultUnit: string
  defaultStorage: StorageType
  estimatedValueInr: number
  weightKg: number
  defaultShelfLifeDays: number
}

export interface AuthUser {
  id: string
  name: string
  email: string
  phone?: string
  mode: AccountMode
  householdName: string
  location: string
}