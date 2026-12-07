import {
  addDaysToDate,
  formatIsoDate,
  getDaysUntilExpiry,
  matchIndianShelfLifeEntry,
} from '../data/indianShelfLife'
import {
  INITIAL_COMMUNITY_POSTS,
  INITIAL_PANTRY_ITEMS,
  INITIAL_USER_PROFILE,
  MOCK_BARCODE_CATALOG,
} from '../data/mockData'
import type {
  BarcodeCatalogMatch,
  CommunityPost,
  PantryItem,
  UserProfile,
} from '../types'
import { apiRequest, USE_MOCK } from './client'

let mockItems: PantryItem[] = INITIAL_PANTRY_ITEMS.map((item) => ({ ...item }))
let mockPosts: CommunityPost[] = INITIAL_COMMUNITY_POSTS.map((post) => ({ ...post }))
let mockProfile: UserProfile = {
  ...INITIAL_USER_PROFILE,
  members: INITIAL_USER_PROFILE.members.map((m) => ({ ...m })),
  alerts: { ...INITIAL_USER_PROFILE.alerts },
  impactStats: { ...INITIAL_USER_PROFILE.impactStats },
}

export interface UpsertPantryInput {
  id?: string
  barcode?: string
  name: string
  category: string
  quantity: number
  unit: string
  storage: PantryItem['storage']
  expiryDate: string
  expirySource: PantryItem['expirySource']
  isOpened?: boolean
  openedDate?: string
  estimatedValueInr: number
  weightKg: number
  batchCode?: string
  addedBy: string
}

export interface BarcodeLookupResult {
  catalogMatch?: BarcodeCatalogMatch
  existingItem?: PantryItem
}

export interface UpsertResult {
  item: PantryItem
  merged: boolean
}

function findMatchingItem(
  items: PantryItem[],
  barcode?: string,
  name?: string,
): PantryItem | undefined {
  const cleanBarcode = barcode?.trim()
  if (cleanBarcode) {
    const byBarcode = items.find(
      (item) => item.barcode && item.barcode.trim() === cleanBarcode,
    )
    if (byBarcode) return byBarcode
  }

  const cleanName = name?.trim().toLowerCase()
  if (cleanName) {
    return items.find((item) => item.name.trim().toLowerCase() === cleanName)
  }

  return undefined
}

function computeShortenedOpenedExpiry(item: PantryItem): string {
  const remainingDays = getDaysUntilExpiry(item.expiryDate)
  if (remainingDays <= 1) {
    return item.expiryDate
  }

  const dbEntry = matchIndianShelfLifeEntry(item.name)
  const dbOpenedCap = dbEntry ? dbEntry.openedCapDays[item.storage] : undefined

  // Shorten remaining shelf life dynamically upon opening:
  // Use DB cap when available, otherwise halve remaining shelf life (min 1 day, max 3 days for fridge/pantry).
  const fallbackCap =
    item.storage === 'freezer'
      ? Math.max(2, Math.floor(remainingDays * 0.6))
      : Math.max(1, Math.min(3, Math.ceil(remainingDays / 2)))

  const targetDays =
    dbOpenedCap !== undefined
      ? Math.min(remainingDays, Math.max(1, dbOpenedCap))
      : Math.min(remainingDays, fallbackCap)

  return addDaysToDate(new Date(), targetDays)
}

export async function getItems(): Promise<PantryItem[]> {
  if (!USE_MOCK) {
    return apiRequest<PantryItem[]>('/pantry/items')
  }
  return mockItems.map((item) => ({ ...item }))
}

export async function lookupBarcode(
  barcode: string,
): Promise<BarcodeLookupResult> {
  const cleanCode = barcode.trim()
  if (!USE_MOCK) {
    return apiRequest<BarcodeLookupResult>('/pantry/barcode-lookup', {
      query: { barcode: cleanCode },
    })
  }

  const catalogMatch = MOCK_BARCODE_CATALOG.find(
    (entry) => entry.barcode === cleanCode,
  )
  const existingItem = findMatchingItem(mockItems, cleanCode, catalogMatch?.name)

  return {
    catalogMatch: catalogMatch ? { ...catalogMatch } : undefined,
    existingItem: existingItem ? { ...existingItem } : undefined,
  }
}

export async function upsertItem(
  input: UpsertPantryInput,
): Promise<UpsertResult> {
  if (!USE_MOCK) {
    return apiRequest<UpsertResult>('/pantry/items', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  }

  const existing = findMatchingItem(mockItems, input.barcode, input.name)

  if (existing) {
    const earliestExpiry =
      input.expiryDate < existing.expiryDate
        ? input.expiryDate
        : existing.expiryDate

    const updated: PantryItem = {
      ...existing,
      quantity: Number((existing.quantity + input.quantity).toFixed(2)),
      estimatedValueInr: Math.round(
        existing.estimatedValueInr + input.estimatedValueInr,
      ),
      weightKg: Number((existing.weightKg + input.weightKg).toFixed(2)),
      expiryDate: earliestExpiry,
      expirySource: input.expirySource,
      storage: input.storage,
      batchCode: input.batchCode || existing.batchCode,
      addedBy: input.addedBy || existing.addedBy,
    }

    mockItems = mockItems.map((item) =>
      item.id === existing.id ? updated : item,
    )
    return { item: { ...updated }, merged: true }
  }

  const created: PantryItem = {
    id: input.id ?? `item-${Date.now()}`,
    barcode: input.barcode?.trim() || undefined,
    name: input.name.trim(),
    category: input.category,
    quantity: input.quantity,
    unit: input.unit,
    storage: input.storage,
    expiryDate: input.expiryDate,
    expirySource: input.expirySource,
    isOpened: Boolean(input.isOpened),
    openedDate: input.isOpened
      ? input.openedDate ?? formatIsoDate(new Date())
      : undefined,
    estimatedValueInr: input.estimatedValueInr,
    weightKg: input.weightKg,
    batchCode: input.batchCode?.trim() || undefined,
    addedBy: input.addedBy,
  }

  mockItems = [created, ...mockItems]
  return { item: { ...created }, merged: false }
}

export async function toggleOpened(
  itemId: string,
): Promise<PantryItem | undefined> {
  if (!USE_MOCK) {
    return apiRequest<PantryItem>(`/pantry/items/${itemId}/toggle-opened`, {
      method: 'PATCH',
    })
  }

  const target = mockItems.find((item) => item.id === itemId)
  if (!target) return undefined

  const nextOpened = !target.isOpened
  const updated: PantryItem = nextOpened
    ? {
        ...target,
        isOpened: true,
        openedDate: formatIsoDate(new Date()),
        expiryDate: computeShortenedOpenedExpiry(target),
      }
    : {
        ...target,
        isOpened: false,
        openedDate: undefined,
      }

  mockItems = mockItems.map((item) => (item.id === itemId ? updated : item))
  return { ...updated }
}

export async function markItemUsed(itemId: string): Promise<void> {
  if (!USE_MOCK) {
    await apiRequest<void>(`/pantry/items/${itemId}/consume`, {
      method: 'POST',
    })
    return
  }

  const target = mockItems.find((item) => item.id === itemId)
  if (target) {
    mockProfile = {
      ...mockProfile,
      impactStats: {
        savedInr: mockProfile.impactStats.savedInr + target.estimatedValueInr,
        savedKg: Number(
          (mockProfile.impactStats.savedKg + target.weightKg).toFixed(1),
        ),
        itemsRescued: mockProfile.impactStats.itemsRescued + 1,
      },
    }
    mockItems = mockItems.filter((item) => item.id !== itemId)
  }
}

export async function getCommunityPosts(): Promise<CommunityPost[]> {
  if (!USE_MOCK) {
    return apiRequest<CommunityPost[]>('/community/posts')
  }
  return mockPosts.map((post) => ({ ...post }))
}

export async function actOnCommunityPost(
  postId: string,
  actorName: string,
): Promise<CommunityPost | undefined> {
  if (!USE_MOCK) {
    return apiRequest<CommunityPost>(`/community/posts/${postId}/action`, {
      method: 'POST',
      body: JSON.stringify({ actorName }),
    })
  }

  const target = mockPosts.find((p) => p.id === postId)
  if (!target) return undefined

  const nextStatus = target.type === 'giveaway' ? 'claimed' : 'fulfilled'
  const updated: CommunityPost = {
    ...target,
    status: nextStatus,
    claimedBy: actorName,
  }
  mockPosts = mockPosts.map((p) => (p.id === postId ? updated : p))
  return { ...updated }
}

export async function createCommunityPost(
  post: Omit<CommunityPost, 'id' | 'createdAt' | 'status'>,
): Promise<CommunityPost> {
  if (!USE_MOCK) {
    return apiRequest<CommunityPost>('/community/posts', {
      method: 'POST',
      body: JSON.stringify(post),
    })
  }

  const created: CommunityPost = {
    ...post,
    id: `post-${Date.now()}`,
    createdAt: 'Just now',
    status: 'open',
  }
  mockPosts = [created, ...mockPosts]
  return { ...created }
}

export async function getUserProfile(): Promise<UserProfile> {
  if (!USE_MOCK) {
    return apiRequest<UserProfile>('/profile')
  }
  return {
    ...mockProfile,
    members: mockProfile.members.map((m) => ({ ...m })),
    alerts: { ...mockProfile.alerts },
    impactStats: { ...mockProfile.impactStats },
  }
}

export async function updateUserProfile(
  patch: Partial<UserProfile>,
): Promise<UserProfile> {
  if (!USE_MOCK) {
    return apiRequest<UserProfile>('/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  }

  mockProfile = {
    ...mockProfile,
    ...patch,
    alerts: patch.alerts
      ? { ...patch.alerts }
      : { ...mockProfile.alerts },
    members: patch.members ?? mockProfile.members,
    impactStats: patch.impactStats ?? mockProfile.impactStats,
  }

  return getUserProfile()
}
