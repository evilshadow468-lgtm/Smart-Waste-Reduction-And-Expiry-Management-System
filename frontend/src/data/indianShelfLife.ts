import type { StorageType } from '../types'

export interface IndianShelfLifeEntry {
  id: string
  label: string
  keywords: string[]
  category: string
  shelfLifeDays: Record<StorageType, number>
  openedCapDays: Record<StorageType, number>
  quickTip: string
}

export const INDIAN_SHELF_LIFE_DB: IndianShelfLifeEntry[] = [
  {
    id: 'curd-dahi',
    label: 'Curd / Dahi',
    keywords: ['curd', 'dahi', 'yogurt', 'mosaru', 'raita'],
    category: 'Dairy',
    shelfLifeDays: {
      fridge: 5,
      pantry: 1,
      freezer: 30,
    },
    openedCapDays: {
      fridge: 3,
      pantry: 1,
      freezer: 14,
    },
    quickTip: 'Use sour curd for kadhi, raita, or dosa batter fermentation.',
  },
  {
    id: 'idli-dosa-batter',
    label: 'Idli / Dosa Batter',
    keywords: ['idli', 'dosa', 'batter', 'uttapam', 'attu'],
    category: 'Fermented Staples',
    shelfLifeDays: {
      fridge: 4,
      pantry: 1,
      freezer: 21,
    },
    openedCapDays: {
      fridge: 2,
      pantry: 1,
      freezer: 14,
    },
    quickTip: 'Add a pinch of cumin & chopped onions for quick crispy uttapam.',
  },
  {
    id: 'cooked-rice',
    label: 'Cooked Rice / Anna',
    keywords: ['cooked rice', 'rice', 'anna', 'chawal', 'pulao', 'biryani'],
    category: 'Cooked Meals',
    shelfLifeDays: {
      fridge: 2,
      pantry: 0,
      freezer: 14,
    },
    openedCapDays: {
      fridge: 1,
      pantry: 0,
      freezer: 10,
    },
    quickTip: 'Reheat thoroughly and toss into lemon rice, curd rice, or veg fried rice.',
  },
  {
    id: 'chapati-roti',
    label: 'Chapati / Roti',
    keywords: ['chapati', 'roti', 'phulka', 'paratha', 'bhakri'],
    category: 'Breads & Grains',
    shelfLifeDays: {
      fridge: 3,
      pantry: 1,
      freezer: 30,
    },
    openedCapDays: {
      fridge: 2,
      pantry: 1,
      freezer: 15,
    },
    quickTip: 'Shred leftover chapatis for masala chapati upma or kothu roti.',
  },
  {
    id: 'milk-paneer',
    label: 'Milk / Paneer',
    keywords: ['milk', 'paneer', 'haalu', 'doodh', 'nandini', 'amul'],
    category: 'Dairy',
    shelfLifeDays: {
      fridge: 3,
      pantry: 0,
      freezer: 45,
    },
    openedCapDays: {
      fridge: 2,
      pantry: 0,
      freezer: 20,
    },
    quickTip: 'Simmer milk before use or turn near-expiry milk into fresh paneer/chenna.',
  },
  {
    id: 'cut-fruit',
    label: 'Cut Fruit / Papaya / Watermelon',
    keywords: ['cut fruit', 'fruit', 'papaya', 'watermelon', 'mango', 'apple', 'pineapple'],
    category: 'Fresh Produce',
    shelfLifeDays: {
      fridge: 2,
      pantry: 0,
      freezer: 30,
    },
    openedCapDays: {
      fridge: 1,
      pantry: 0,
      freezer: 14,
    },
    quickTip: 'Blend ripe cut fruit into lassi, smoothies, or fruit custard immediately.',
  },
  {
    id: 'cooked-dal-sambar',
    label: 'Cooked Dal / Sambar',
    keywords: ['dal', 'sambar', 'rasam', 'curry', 'sabzi'],
    category: 'Cooked Meals',
    shelfLifeDays: {
      fridge: 3,
      pantry: 0,
      freezer: 21,
    },
    openedCapDays: {
      fridge: 2,
      pantry: 0,
      freezer: 14,
    },
    quickTip: 'Bring to a rolling boil before serving; pair with hot steamed rice.',
  },
  {
    id: 'leafy-herbs',
    label: 'Coriander / Curry Leaves / Spinach',
    keywords: ['coriander', 'dhania', 'curry leaves', 'palak', 'spinach', 'methi'],
    category: 'Fresh Produce',
    shelfLifeDays: {
      fridge: 5,
      pantry: 1,
      freezer: 20,
    },
    openedCapDays: {
      fridge: 3,
      pantry: 1,
      freezer: 15,
    },
    quickTip: 'Grind wilting coriander or mint into green chutney or freeze in ice cubes.',
  },
]

const DEFAULT_FALLBACK_DAYS: Record<StorageType, number> = {
  fridge: 4,
  pantry: 7,
  freezer: 30,
}

export function formatIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDaysToDate(baseDate: Date, days: number): string {
  const result = new Date(baseDate)
  result.setHours(0, 0, 0, 0)
  result.setDate(result.getDate() + days)
  return formatIsoDate(result)
}

export function getDaysUntilExpiry(expiryDate: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(`${expiryDate}T00:00:00`)
  const diffMs = target.getTime() - today.getTime()
  return Math.round(diffMs / (1000 * 60 * 60 * 24))
}

export function matchIndianShelfLifeEntry(name: string): IndianShelfLifeEntry | undefined {
  const normalized = name.trim().toLowerCase()
  if (!normalized) return undefined

  return INDIAN_SHELF_LIFE_DB.find((entry) =>
    entry.keywords.some((kw) => normalized.includes(kw)),
  )
}

export interface EstimatedIndianExpiry {
  expiryDate: string
  shelfLifeDays: number
  matchedLabel: string
  category: string
  quickTip: string
  matchedFromDb: boolean
}

export function estimateExpiryFromIndianDB(
  name: string,
  storage: StorageType,
): EstimatedIndianExpiry {
  const match = matchIndianShelfLifeEntry(name)
  const shelfLifeDays = match
    ? match.shelfLifeDays[storage]
    : DEFAULT_FALLBACK_DAYS[storage]

  return {
    expiryDate: addDaysToDate(new Date(), shelfLifeDays),
    shelfLifeDays,
    matchedLabel: match ? match.label : 'General Indian Staple',
    category: match ? match.category : 'Pantry Staples',
    quickTip: match
      ? match.quickTip
      : 'Store in an airtight container away from moisture and heat.',
    matchedFromDb: Boolean(match),
  }
}
