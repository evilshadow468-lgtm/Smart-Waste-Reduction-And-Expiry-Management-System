import type { StorageType } from '../types'

export interface IndianShelfLifeEntry {
  id: string
  matchedLabel: string
  keywords: string[]
  category: string
  shelfLifeDays: Record<StorageType, number>
  openedCapDays: Record<StorageType, number>
  estimatedValueInr: number
  defaultWeightKg: number
  quickTip: string
}

export const INDIAN_SHELF_LIFE_DB: IndianShelfLifeEntry[] = [
  // Fruits (Fresh Produce)
  {
    id: 'banana',
    matchedLabel: 'Banana',
    keywords: ['banana', 'elaichi banana', 'robusta', 'nendra'],
    category: 'Fresh Produce',
    shelfLifeDays: { fridge: 4, pantry: 3, freezer: 45 },
    openedCapDays: { fridge: 2, pantry: 2, freezer: 30 },
    estimatedValueInr: 40,
    defaultWeightKg: 0.5,
    quickTip: 'Keep away from ripe apples/tomatoes in pantry to slow ripening.',
  },
  {
    id: 'apple',
    matchedLabel: 'Apple',
    keywords: ['apple', 'shimla apple', 'kashmiri apple'],
    category: 'Fresh Produce',
    shelfLifeDays: { fridge: 21, pantry: 7, freezer: 60 },
    openedCapDays: { fridge: 10, pantry: 4, freezer: 30 },
    estimatedValueInr: 120,
    defaultWeightKg: 0.5,
    quickTip: 'Refrigerate in a perforated bag for crispness.',
  },
  {
    id: 'mango',
    matchedLabel: 'Mango',
    keywords: ['mango', 'alphonso', 'kesar', 'totapuri', 'banganapalli'],
    category: 'Fresh Produce',
    shelfLifeDays: { fridge: 7, pantry: 4, freezer: 60 },
    openedCapDays: { fridge: 3, pantry: 1, freezer: 45 },
    estimatedValueInr: 150,
    defaultWeightKg: 0.75,
    quickTip: 'Ripen at room temperature first, then chill.',
  },
  {
    id: 'citrus_grapes',
    matchedLabel: 'Citrus & Grapes',
    keywords: ['orange', 'mosambi', 'sweet lime', 'grapes', 'pomegranate', 'guava', 'papaya'],
    category: 'Fresh Produce',
    shelfLifeDays: { fridge: 10, pantry: 4, freezer: 45 },
    openedCapDays: { fridge: 4, pantry: 2, freezer: 30 },
    estimatedValueInr: 80,
    defaultWeightKg: 0.5,
    quickTip: 'Wash only right before eating to avoid moisture spoilage.',
  },

  // Fresh Produce (Vegetables & Herbs)
  {
    id: 'leafy_greens',
    matchedLabel: 'Leafy Greens (Palak / Coriander)',
    keywords: ['palak', 'spinach', 'coriander', 'dhaniya', 'methi', 'fenugreek', 'curry leaves', 'pudina', 'mint', 'lettuce'],
    category: 'Fresh Produce',
    shelfLifeDays: { fridge: 4, pantry: 1, freezer: 30 },
    openedCapDays: { fridge: 2, pantry: 1, freezer: 20 },
    estimatedValueInr: 25,
    defaultWeightKg: 0.25,
    quickTip: 'Wrap loosely in dry paper/cloth inside an open container.',
  },
  {
    id: 'tomato_veg',
    matchedLabel: 'Tomatoes & Daily Vegetables',
    keywords: ['tomato', 'onion', 'potato', 'bhindi', 'okra', 'brinjal', 'capsicum', 'carrot', 'beans', 'cabbage', 'cauliflower'],
    category: 'Fresh Produce',
    shelfLifeDays: { fridge: 7, pantry: 4, freezer: 45 },
    openedCapDays: { fridge: 3, pantry: 2, freezer: 30 },
    estimatedValueInr: 45,
    defaultWeightKg: 0.5,
    quickTip: 'Store potatoes and onions separately from tomatoes.',
  },

  // Medicine
  {
    id: 'medicine_tablets',
    matchedLabel: 'Medicine Tablets / Capsules',
    keywords: ['tablet', 'tablets', 'capsule', 'capsules', 'paracetamol', 'dolo', 'crocin', 'azithromycin', 'ibuprofen', 'pantoprazole', 'medicine', 'strip'],
    category: 'medicine',
    shelfLifeDays: { fridge: 180, pantry: 180, freezer: 30 },
    openedCapDays: { fridge: 90, pantry: 90, freezer: 15 },
    estimatedValueInr: 65,
    defaultWeightKg: 0.05,
    quickTip: 'Check the exact printed strip expiry and keep dry.',
  },
  {
    id: 'medicine_syrup_drops',
    matchedLabel: 'Medicine Syrup / Drops / Ointment',
    keywords: ['syrup', 'suspension', 'drops', 'eye drops', 'ear drops', 'ointment', 'gel', 'cream', 'inhaler'],
    category: 'medicine',
    shelfLifeDays: { fridge: 90, pantry: 60, freezer: 7 },
    openedCapDays: { fridge: 30, pantry: 21, freezer: 7 },
    estimatedValueInr: 95,
    defaultWeightKg: 0.1,
    quickTip: 'Once opened, syrups and drops usually have a shorter usable window.',
  },

  // Dairy
  {
    id: 'curd_dahi',
    matchedLabel: 'Curd / Dahi',
    keywords: ['curd', 'dahi', 'yogurt', 'yoghurt', 'chaas', 'buttermilk', 'lassi'],
    category: 'Dairy',
    shelfLifeDays: { fridge: 5, pantry: 1, freezer: 30 },
    openedCapDays: { fridge: 2, pantry: 1, freezer: 20 },
    estimatedValueInr: 35,
    defaultWeightKg: 0.4,
    quickTip: 'Use a clean dry spoon so curd stays less sour.',
  },
  {
    id: 'milk',
    matchedLabel: 'Milk',
    keywords: ['milk', 'toned milk', 'full cream', 'nandini', 'amul milk'],
    category: 'Dairy',
    shelfLifeDays: { fridge: 4, pantry: 1, freezer: 30 },
    openedCapDays: { fridge: 2, pantry: 1, freezer: 20 },
    estimatedValueInr: 32,
    defaultWeightKg: 0.5,
    quickTip: 'Boil or keep chilled at the back of the fridge.',
  },
  {
    id: 'paneer_cheese_butter',
    matchedLabel: 'Paneer / Cheese / Butter',
    keywords: ['paneer', 'cottage cheese', 'cheese', 'butter', 'ghee'],
    category: 'Dairy',
    shelfLifeDays: { fridge: 7, pantry: 2, freezer: 45 },
    openedCapDays: { fridge: 3, pantry: 1, freezer: 30 },
    estimatedValueInr: 90,
    defaultWeightKg: 0.2,
    quickTip: 'Keep paneer submerged in water in the fridge, changed daily.',
  },

  // Fermented Staples
  {
    id: 'idli_dosa_batter',
    matchedLabel: 'Idli / Dosa Batter',
    keywords: ['batter', 'idli batter', 'dosa batter', 'fermented'],
    category: 'Fermented Staples',
    shelfLifeDays: { fridge: 5, pantry: 1, freezer: 30 },
    openedCapDays: { fridge: 2, pantry: 1, freezer: 20 },
    estimatedValueInr: 55,
    defaultWeightKg: 0.5,
    quickTip: 'Leave headroom in the container as fermentation continues.',
  },

  // Cooked Meals
  {
    id: 'cooked_meals',
    matchedLabel: 'Cooked Meals (Dal / Curry / Rice)',
    keywords: ['dal', 'sambar', 'rasam', 'curry', 'sabzi', 'rice', 'biryani', 'chapati', 'roti', 'cooked', 'leftover'],
    category: 'Cooked Meals',
    shelfLifeDays: { fridge: 3, pantry: 1, freezer: 30 },
    openedCapDays: { fridge: 2, pantry: 1, freezer: 20 },
    estimatedValueInr: 85,
    defaultWeightKg: 0.5,
    quickTip: 'Cool before refrigerating and reheat thoroughly once.',
  },

  // Breads & Grains
  {
    id: 'breads_grains',
    matchedLabel: 'Bread / Pav / Bun',
    keywords: ['bread', 'pav', 'bun', 'loaf', 'kulcha', 'naan'],
    category: 'Breads & Grains',
    shelfLifeDays: { fridge: 7, pantry: 4, freezer: 45 },
    openedCapDays: { fridge: 4, pantry: 2, freezer: 30 },
    estimatedValueInr: 35,
    defaultWeightKg: 0.4,
    quickTip: 'Seal tightly in a bag to prevent drying out.',
  },

  // Frozen Vegetables
  {
    id: 'frozen_vegetables',
    matchedLabel: 'Frozen Vegetables (Peas / Corn)',
    keywords: ['frozen peas', 'sweet corn', 'frozen veg', 'frozen vegetable', 'frozen'],
    category: 'Frozen Vegetables',
    shelfLifeDays: { fridge: 3, pantry: 1, freezer: 90 },
    openedCapDays: { fridge: 2, pantry: 1, freezer: 45 },
    estimatedValueInr: 70,
    defaultWeightKg: 0.5,
    quickTip: 'Keep frozen continuously; do not refreeze thawed packs.',
  },

  // Instant & Packaged
  {
    id: 'instant_packaged',
    matchedLabel: 'Instant & Packaged Foods',
    keywords: ['noodles', 'maggi', 'pasta', 'biscuit', 'biscuits', 'chips', 'namkeen', 'oats', 'poha', 'upma', 'sauce', 'pickle', 'packaged', 'instant'],
    category: 'Instant & Packaged',
    shelfLifeDays: { fridge: 120, pantry: 90, freezer: 180 },
    openedCapDays: { fridge: 30, pantry: 14, freezer: 60 },
    estimatedValueInr: 50,
    defaultWeightKg: 0.25,
    quickTip: 'Move open snacks or dry mixes into airtight containers.',
  },

  // Flours & Grains
  {
    id: 'flours_grains',
    matchedLabel: 'Flours, Rice & Pulses',
    keywords: ['atta', 'flour', 'maida', 'besan', 'sooji', 'rava', 'rice', 'basmati', 'dal', 'moong', 'toor', 'chana', 'rajma', 'grain', 'grains'],
    category: 'Flours & Grains',
    shelfLifeDays: { fridge: 180, pantry: 120, freezer: 240 },
    openedCapDays: { fridge: 90, pantry: 60, freezer: 120 },
    estimatedValueInr: 110,
    defaultWeightKg: 1.0,
    quickTip: 'Store in airtight bins away from moisture and pests.',
  },

  // Others
  {
    id: 'others',
    matchedLabel: 'Pantry Item',
    keywords: ['other', 'others', 'misc', 'miscellaneous'],
    category: 'Others',
    shelfLifeDays: { fridge: 14, pantry: 30, freezer: 90 },
    openedCapDays: { fridge: 5, pantry: 14, freezer: 45 },
    estimatedValueInr: 50,
    defaultWeightKg: 0.3,
    quickTip: 'Verify label instructions for best storage.',
  },
]

export interface IndianShelfLifeEstimate {
  matchedLabel: string
  category: string
  shelfLifeDays: number
  expiryDate: string
  estimatedValueInr: number
  weightKg: number
  quickTip: string
}

export function formatIsoDate(date: Date): string {
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDaysToDate(baseDate: Date, days: number): string {
  const copy = new Date(
    Date.UTC(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth(),
      baseDate.getUTCDate() + Math.round(days),
    ),
  )
  return formatIsoDate(copy)
}

export function getDaysUntilExpiry(expiryIso: string): number {
  const match = expiryIso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return 0
  const targetUtcMs = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  )
  const now = new Date()
  const todayUtcMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  )
  return Math.round((targetUtcMs - todayUtcMs) / 86_400_000)
}

export function matchIndianShelfLifeEntry(
  itemName: string,
): IndianShelfLifeEntry | undefined {
  const clean = itemName.trim().toLowerCase()
  if (!clean) return undefined

  for (const entry of INDIAN_SHELF_LIFE_DB) {
    if (entry.keywords.some((kw) => clean.includes(kw.toLowerCase()))) {
      return entry
    }
  }
  return undefined
}

export function estimateExpiryFromIndianDB(
  itemName: string,
  storage: StorageType,
): IndianShelfLifeEstimate {
  const matched = matchIndianShelfLifeEntry(itemName)
  if (matched) {
    const days = matched.shelfLifeDays[storage]
    return {
      matchedLabel: matched.matchedLabel,
      category: matched.category,
      shelfLifeDays: days,
      expiryDate: addDaysToDate(new Date(), days),
      estimatedValueInr: matched.estimatedValueInr,
      weightKg: matched.defaultWeightKg,
      quickTip: matched.quickTip,
    }
  }

  const fallbackDays =
    storage === 'freezer' ? 60 : storage === 'fridge' ? 5 : 30
  const fallbackValue =
    storage === 'freezer' ? 80 : storage === 'fridge' ? 45 : 60

  return {
    matchedLabel: itemName.trim() || 'Pantry Item',
    category: 'Others',
    shelfLifeDays: fallbackDays,
    expiryDate: addDaysToDate(new Date(), fallbackDays),
    estimatedValueInr: fallbackValue,
    weightKg: 0.5,
    quickTip: 'Estimated from storage type; adjust if pack specifies otherwise.',
  }
}