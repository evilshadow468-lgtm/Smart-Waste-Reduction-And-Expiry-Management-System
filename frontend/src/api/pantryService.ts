import {
  addDaysToDate,
  estimateExpiryFromIndianDB,
  formatIsoDate,
  getDaysUntilExpiry,
  matchIndianShelfLifeEntry,
} from '../data/indianShelfLife'
import {
  INITIAL_PANTRY_ITEMS,
  INITIAL_USER_PROFILE,
  MOCK_BARCODE_CATALOG,
} from '../data/mockData'
import type {
  BarcodeCatalogMatch,
  CommunityPost,
  ExpirySource,
  MedicineStorageCondition,
  PantryItem,
  StorageType,
  UserProfile,
} from '../types'
import { isMedicineCategory } from '../types'
import { getStoredUser } from './authService'
import { apiRequest, USE_MOCK } from './client'

let mockItems: PantryItem[] = INITIAL_PANTRY_ITEMS.map((item) => ({ ...item }))
let mockPosts: CommunityPost[] = []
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
  originalExpiryDate?: string
  expirySource: PantryItem['expirySource']
  isOpened?: boolean
  openedDate?: string
  estimatedValueInr: number
  weightKg: number
  batchCode?: string
  addedBy: string
  dosageOrStrength?: string
  storageCondition?: MedicineStorageCondition
  isPrescription?: boolean
}

export interface BarcodeLookupResult {
  catalogMatch?: BarcodeCatalogMatch
  existingItem?: PantryItem
  source?: 'shelf' | 'openfoodfacts' | 'indian_cache' | 'not_found'
  estimatedExpiryDate?: string
  expirySource?: ExpirySource
  shelfLifeTip?: string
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

interface OpenFoodFactsProduct {
  product_name?: string
  product_name_en?: string
  generic_name?: string
  brands?: string
  categories?: string
  categories_tags?: string[]
  quantity?: string
  product_quantity?: number | string
  product_quantity_unit?: string
  expiration_date?: string
}

interface OpenFoodFactsResponse {
  status?: number
  product?: OpenFoodFactsProduct
}

function inferStorageFromProduct(name: string, categoriesText: string): StorageType {
  const combined = `${name} ${categoriesText}`.toLowerCase()
  if (
    combined.includes('frozen') ||
    combined.includes('ice cream') ||
    combined.includes('ice-cream')
  ) {
    return 'freezer'
  }
  if (
    combined.includes('milk') ||
    combined.includes('curd') ||
    combined.includes('dahi') ||
    combined.includes('yogurt') ||
    combined.includes('paneer') ||
    combined.includes('butter') ||
    combined.includes('cheese') ||
    combined.includes('batter') ||
    combined.includes('fresh') ||
    combined.includes('dairy') ||
    combined.includes('refrigerated')
  ) {
    return 'fridge'
  }
  return 'pantry'
}

function parseWeightKgAndUnit(product: OpenFoodFactsProduct): {
  weightKg: number
  unit: string
} {
  const rawQtyText = product.quantity?.trim()
  const numericQty = Number(product.product_quantity)
  const rawUnit = product.product_quantity_unit?.trim().toLowerCase()

  if (!Number.isNaN(numericQty) && numericQty > 0 && rawUnit) {
    if (rawUnit === 'g' || rawUnit === 'ml') {
      return {
        weightKg: Number(Math.max(0.05, numericQty / 1000).toFixed(2)),
        unit: `pack (${numericQty}${rawUnit})`,
      }
    }
    if (rawUnit === 'kg' || rawUnit === 'l') {
      return {
        weightKg: Number(numericQty.toFixed(2)),
        unit: `pack (${numericQty}${rawUnit})`,
      }
    }
  }

  if (rawQtyText) {
    const match = rawQtyText.match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|l)\b/i)
    if (match) {
      const value = Number(match[1])
      const u = match[2].toLowerCase()
      const weightKg =
        u === 'kg' || u === 'l'
          ? Number(value.toFixed(2))
          : Number(Math.max(0.05, value / 1000).toFixed(2))
      return {
        weightKg,
        unit: `pack (${rawQtyText})`,
      }
    }
    return { weightKg: 0.5, unit: rawQtyText }
  }

  return { weightKg: 0.5, unit: 'pack' }
}

function parseOffExpirationDate(raw?: string): string | undefined {
  if (!raw) return undefined
  const trimmed = raw.trim()
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (isoMatch) return trimmed

  const dmyMatch = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/)
  if (dmyMatch) {
    const day = Number(dmyMatch[1])
    const month = Number(dmyMatch[2]) - 1
    const year =
      dmyMatch[3].length === 2 ? 2000 + Number(dmyMatch[3]) : Number(dmyMatch[3])
    const d = new Date(year, month, day)
    if (!Number.isNaN(d.getTime())) {
      return formatIsoDate(d)
    }
  }
  return undefined
}

async function fetchOpenFoodFactsProduct(
  barcode: string,
): Promise<OpenFoodFactsProduct | null> {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), 3500)

  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`,
      { signal: controller.signal },
    )
    if (!response.ok) return null
    const data = (await response.json()) as OpenFoodFactsResponse
    if (data.status !== 1 || !data.product) return null
    return data.product
  } catch {
    return null
  } finally {
    window.clearTimeout(timeoutId)
  }
}

export async function lookupBarcode(
  barcode: string,
): Promise<BarcodeLookupResult> {
  const cleanCode = barcode.trim()
  if (!cleanCode) {
    return { source: 'not_found' }
  }

  const currentItems = USE_MOCK ? mockItems : await getItems()

  const existingByBarcode = findMatchingItem(currentItems, cleanCode)
  const localCacheMatch = MOCK_BARCODE_CATALOG.find(
    (entry) => entry.barcode === cleanCode,
  )

  if (existingByBarcode) {
    const fallbackEst = estimateExpiryFromIndianDB(
      existingByBarcode.name,
      existingByBarcode.storage,
    )
    return {
      existingItem: { ...existingByBarcode },
      catalogMatch: localCacheMatch
        ? { ...localCacheMatch }
        : {
            barcode: cleanCode,
            name: existingByBarcode.name,
            category: existingByBarcode.category,
            defaultUnit: existingByBarcode.unit,
            defaultStorage: existingByBarcode.storage,
            estimatedValueInr: existingByBarcode.estimatedValueInr,
            weightKg: existingByBarcode.weightKg,
            defaultShelfLifeDays: fallbackEst.shelfLifeDays,
          },
      source: 'shelf',
      estimatedExpiryDate: existingByBarcode.expiryDate,
      expirySource: existingByBarcode.expirySource,
      shelfLifeTip: fallbackEst.quickTip,
    }
  }

  const offProduct = await fetchOpenFoodFactsProduct(cleanCode)
  if (offProduct) {
    const rawName =
      offProduct.product_name ||
      offProduct.product_name_en ||
      offProduct.generic_name ||
      localCacheMatch?.name ||
      `Product ${cleanCode}`
    const brandPrefix =
      offProduct.brands &&
      !rawName.toLowerCase().includes(offProduct.brands.split(',')[0].trim().toLowerCase())
        ? `${offProduct.brands.split(',')[0].trim()} `
        : ''
    const resolvedName = `${brandPrefix}${rawName}`.trim()

    const categoriesText =
      offProduct.categories || offProduct.categories_tags?.join(' ') || ''
    const primaryCategory =
      offProduct.categories?.split(',')[0]?.trim() ||
      localCacheMatch?.category ||
      'Packaged Food'

    const suggestedStorage = inferStorageFromProduct(resolvedName, categoriesText)
    const { weightKg, unit } = parseWeightKgAndUnit(offProduct)
    const offExpiry = parseOffExpirationDate(offProduct.expiration_date)
    const indianEstimate = estimateExpiryFromIndianDB(
      resolvedName,
      suggestedStorage,
    )

    const resolvedExpiry = offExpiry ?? indianEstimate.expiryDate
    const resolvedExpirySource: ExpirySource = offExpiry
      ? 'manual'
      : 'indian_db_fallback'

    const matchedOnShelfByName = findMatchingItem(
      currentItems,
      undefined,
      resolvedName,
    )

    return {
      existingItem: matchedOnShelfByName
        ? { ...matchedOnShelfByName }
        : undefined,
      catalogMatch: {
        barcode: cleanCode,
        name: resolvedName,
        category: primaryCategory,
        defaultUnit: unit,
        defaultStorage: suggestedStorage,
        estimatedValueInr: localCacheMatch?.estimatedValueInr ?? 60,
        weightKg,
        defaultShelfLifeDays: indianEstimate.shelfLifeDays,
      },
      source: 'openfoodfacts',
      estimatedExpiryDate: resolvedExpiry,
      expirySource: resolvedExpirySource,
      shelfLifeTip: indianEstimate.quickTip,
    }
  }

  if (localCacheMatch) {
    const existingByName = findMatchingItem(
      currentItems,
      cleanCode,
      localCacheMatch.name,
    )
    const indianEstimate = estimateExpiryFromIndianDB(
      localCacheMatch.name,
      localCacheMatch.defaultStorage,
    )
    const estimatedExpiryDate = addDaysToDate(
      new Date(),
      localCacheMatch.defaultShelfLifeDays || indianEstimate.shelfLifeDays,
    )

    return {
      catalogMatch: { ...localCacheMatch },
      existingItem: existingByName ? { ...existingByName } : undefined,
      source: 'indian_cache',
      estimatedExpiryDate,
      expirySource: 'indian_db_fallback',
      shelfLifeTip: indianEstimate.quickTip,
    }
  }

  if (!USE_MOCK) {
    return apiRequest<BarcodeLookupResult>('/pantry/barcode-lookup', {
      query: { barcode: cleanCode },
    })
  }

  return { source: 'not_found' }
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
      dosageOrStrength: input.dosageOrStrength || existing.dosageOrStrength,
      storageCondition: input.storageCondition || existing.storageCondition,
      isPrescription:
        input.isPrescription !== undefined
          ? input.isPrescription
          : existing.isPrescription,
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
    originalExpiryDate: input.originalExpiryDate,
    expirySource: input.expirySource,
    isOpened: Boolean(input.isOpened),
    openedDate: input.isOpened
      ? input.openedDate ?? formatIsoDate(new Date())
      : undefined,
    estimatedValueInr: input.estimatedValueInr,
    weightKg: input.weightKg,
    batchCode: input.batchCode?.trim() || undefined,
    addedBy: input.addedBy,
    dosageOrStrength: input.dosageOrStrength?.trim() || undefined,
    storageCondition: input.storageCondition,
    isPrescription: input.isPrescription,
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

  const updated: PantryItem = !target.isOpened
    ? (() => {
        const baseExpiry = target.originalExpiryDate ?? target.expiryDate
        return {
          ...target,
          isOpened: true,
          openedDate: formatIsoDate(new Date()),
          originalExpiryDate: baseExpiry,
          expiryDate: computeShortenedOpenedExpiry({
            ...target,
            expiryDate: baseExpiry,
          }),
        }
      })()
    : {
        ...target,
        isOpened: false,
        openedDate: undefined,
        expiryDate: target.originalExpiryDate ?? target.expiryDate,
        originalExpiryDate: undefined,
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
  actorName?: string,
): Promise<CommunityPost | undefined> {
  const activeActor = actorName?.trim() || getStoredUser()?.name || 'Member'
  if (!USE_MOCK) {
    return apiRequest<CommunityPost>(`/community/posts/${postId}/action`, {
      method: 'POST',
      body: JSON.stringify({ actorName: activeActor }),
    })
  }

  const target = mockPosts.find((p) => p.id === postId)
  if (!target) return undefined

  const nextStatus = target.type === 'giveaway' ? 'claimed' : 'fulfilled'
  const updated: CommunityPost = {
    ...target,
    status: nextStatus,
    claimedBy: activeActor,
  }
  mockPosts = mockPosts.map((p) => (p.id === postId ? updated : p))
  return { ...updated }
}

export async function createCommunityPost(
  post: Omit<CommunityPost, 'id' | 'createdAt' | 'status'>,
): Promise<CommunityPost> {
  if (isMedicineCategory(post.category)) {
    throw new Error('Medicine items cannot be shared on community giveaways.')
  }

  const currentUser = getStoredUser()
  const payload = {
    ...post,
    postedBy: currentUser?.name || post.postedBy,
    postedByRole: currentUser?.role || post.postedByRole || 'user',
    postedByVerificationStatus:
      currentUser?.verificationStatus ||
      post.postedByVerificationStatus ||
      'not_required',
    contactNumber: currentUser?.phone || post.contactNumber || post.location,
    location: currentUser?.phone || post.contactNumber || post.location,
  }

  if (!USE_MOCK) {
    const created = await apiRequest<CommunityPost>('/community/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    return created
  }

  if (payload.sourceItemId) {
    mockItems = mockItems.filter((item) => item.id !== payload.sourceItemId)
  }

  const created: CommunityPost = {
    ...payload,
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