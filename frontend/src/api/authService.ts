import type {
  AccountMode,
  AuthUser,
  UserProfile,
  UserRole,
  VerificationStatus,
} from '../types'
import { AUTH_STORAGE_KEY, apiRequest } from './client'

export function getStoredUser(): AuthUser | null {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as AuthUser
  } catch {
    return null
  }
}

export function setStoredUser(user: AuthUser | null): void {
  if (!user) {
    window.localStorage.removeItem(AUTH_STORAGE_KEY)
  } else {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user))
  }
}

export function syncStoredUserFromProfile(profile: UserProfile): AuthUser | null {
  const existing = getStoredUser()
  if (!existing || existing.id !== profile.id) return existing

  const next: AuthUser = {
    ...existing,
    name: profile.name,
    mode: profile.mode,
    role: profile.role ?? existing.role ?? 'user',
    verificationStatus:
      profile.verificationStatus ??
      existing.verificationStatus ??
      'not_required',
    orphanageName: profile.orphanageName ?? existing.orphanageName,
    registrationNumber:
      profile.registrationNumber ?? existing.registrationNumber,
    contactPerson: profile.contactPerson ?? existing.contactPerson,
    phone: profile.phone ?? existing.phone,
    address: profile.address ?? existing.address,
    city: profile.city ?? existing.city,
    proofDocumentUrl: profile.proofDocumentUrl ?? existing.proofDocumentUrl,
    proofDocumentName: profile.proofDocumentName ?? existing.proofDocumentName,
    householdName: profile.householdName,
    location: profile.location,
  }
  setStoredUser(next)
  return next
}

export async function loginUser(
  email: string,
  password: string,
): Promise<AuthUser> {
  const user = await apiRequest<AuthUser>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  setStoredUser(user)
  return user
}

export interface SignupPayload {
  name: string
  email: string
  password: string
  phone: string
  mode: AccountMode
  role: UserRole
  householdName?: string
  location?: string
  orphanageName?: string
  registrationNumber?: string
  contactPerson?: string
  address?: string
  city?: string
  proofDocumentUrl?: string
  proofDocumentName?: string
}

export async function signupUser(input: SignupPayload): Promise<AuthUser> {
  const user = await apiRequest<AuthUser>('/auth/signup', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  setStoredUser(user)
  return user
}

export async function verifyOrphanageAccount(
  userId: string,
  status: VerificationStatus,
): Promise<AuthUser> {
  const updated = await apiRequest<AuthUser>(
    `/auth/orphanages/${encodeURIComponent(userId)}/verify`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
  )
  const current = getStoredUser()
  if (current && current.id === updated.id) {
    setStoredUser(updated)
  }
  return updated
}

export function logoutUser(): void {
  setStoredUser(null)
}
