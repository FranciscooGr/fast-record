/**
 * Session storage helpers (JWT + public user info in localStorage).
 */

const TOKEN_KEY = 'fr_token';
const USUARIO_KEY = 'fr_usuario';

export interface UsuarioSesion {
  nombre: string;
  apellido: string | null;
  email: string | null;
  moneda_principal: string;
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USUARIO_KEY);
}

export function getUsuario(): UsuarioSesion | null {
  const raw = localStorage.getItem(USUARIO_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UsuarioSesion;
  } catch {
    return null;
  }
}

export function setUsuario(usuario: UsuarioSesion): void {
  localStorage.setItem(USUARIO_KEY, JSON.stringify(usuario));
}

export function logout(): void {
  clearToken();
  window.location.assign('/login');
}
