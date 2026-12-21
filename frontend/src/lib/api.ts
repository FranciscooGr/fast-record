/**
 * Authenticated fetch helpers. Adds `Authorization: Bearer` and logs out on 401.
 */

import { getToken, logout } from './auth';

export const API_URL: string = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';
export const WS_URL: string = API_URL.replace(/^http/, 'ws');

export class ApiError extends Error {
  status: number;
  detail: string | null;

  constructor(status: number, detail: string | null) {
    super(detail ?? `Error ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

async function readDetail(res: Response): Promise<string | null> {
  try {
    const body: unknown = await res.json();
    if (body && typeof body === 'object' && 'detail' in body) {
      const detail = (body as { detail: unknown }).detail;
      if (typeof detail === 'string') return detail;
    }
  } catch {
    // body was not JSON
  }
  return null;
}

/** Fetch `path` (relative to API_URL, or absolute) with the session token. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const url = path.startsWith('http') ? path : `${API_URL}${path}`;
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers });
  } catch {
    // "Failed to fetch": sin red o servidor caído
    throw new ApiError(0, 'No pudimos conectar con el servidor. Revisá tu conexión e intentá de nuevo.');
  }

  if (res.status === 401) {
    logout();
    throw new ApiError(401, 'Sesión expirada');
  }
  if (!res.ok) {
    throw new ApiError(res.status, await readDetail(res));
  }
  return res;
}

/** SWR fetcher using the authenticated client. */
export async function swrFetcher<T>(path: string): Promise<T> {
  const res = await apiFetch(path);
  return (await res.json()) as T;
}
