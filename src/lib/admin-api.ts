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
