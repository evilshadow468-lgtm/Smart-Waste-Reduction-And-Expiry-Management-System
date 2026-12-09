import type { AccountMode, AuthUser } from '../types'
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

export async function loginUser(email: string, password: string): Promise<AuthUser> {
  const user = await apiRequest<AuthUser>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  setStoredUser(user)
  return user
}

export async function signupUser(input: {
  name: string
  email: string
  password: string
  phone: string
  mode: AccountMode
  householdName?: string
  location?: string
}): Promise<AuthUser> {
  const user = await apiRequest<AuthUser>('/auth/signup', {
    method: 'POST',
    body: JSON.stringify(input),
  })
  setStoredUser(user)
  return user
}

export function logoutUser(): void {
  setStoredUser(null)
}