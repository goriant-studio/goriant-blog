// Client helper for the admin pages. Every request goes to the API with the session cookie.

type CloudGlobal = { apiUrl?: string };

/** Error from a failed admin request; `status` is the HTTP status (0 for network errors). */
export type AdminApiError = Error & { status: number };

/**
 * fetch wrapper for /api/admin/*. `body` must already be a JSON string.
 * Throws an Error with a `status` property when the response is not 2xx.
 */
export async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = (window as unknown as { GoriantCloud?: CloudGlobal }).GoriantCloud?.apiUrl ?? '';
  return requestJson<T>(base, path, init);
}

/**
 * Neon game server (neon.goriant.com) admin routes, e.g. /api/admin/shop/report.
 * The neon server checks admin rights by asking api.goriant.com with the same session cookie.
 * Override with PUBLIC_NEON_API_URL (e.g. http://localhost:5174 for the neon Vite dev server).
 */
export const NEON_API_URL = (import.meta.env.PUBLIC_NEON_API_URL || 'https://neon.goriant.com').replace(/\/$/, '');

export function neonAdminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  return requestJson<T>(NEON_API_URL, path, init);
}

async function requestJson<T>(base: string, path: string, init: RequestInit): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && init.body !== null && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(base + path, { ...init, headers, credentials: 'include' });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = new Error(data?.error || `HTTP ${res.status}`) as AdminApiError;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

/** Who is calling; throws with status 401 (signed out) or 403 (not an admin). */
export function checkAdmin() {
  return adminFetch<{ admin: true; user: { id: string; name: string; email: string } }>('/api/admin/me');
}
