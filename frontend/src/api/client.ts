export const USE_MOCK = false

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1'

export const AUTH_STORAGE_KEY = 'annapurna_auth_user'

export function getActiveUserId(): string | null {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { id?: string }
    return parsed.id || null
  } catch {
    return null
  }
}

export interface ApiRequestOptions extends RequestInit {
  query?: Record<string, string | number | boolean | undefined>
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { query, headers, ...rest } = options
  const url = new URL(`${API_BASE_URL}${path}`)

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined) {
        url.searchParams.set(key, String(value))
      }
    })
  }

  const activeUserId = getActiveUserId()

  const response = await fetch(url.toString(), {
    headers: {
      'Content-Type': 'application/json',
      ...(activeUserId ? { 'X-User-Id': activeUserId } : {}),
      ...headers,
    },
    ...rest,
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(
      `API request failed (${response.status} ${response.statusText}): ${errorText}`,
    )
  }

  return (await response.json()) as T
}