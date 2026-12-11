// Cliente HTTP central del CRM v3: todas las llamadas a /api pasan por aquí.
// v1.4.0 A9: el JWT vive SOLO en cookie HttpOnly (el servidor la emite al
// iniciar sesión y al entrar a un salón); nada de tokens en localStorage.
// getToken/setToken se mantienen por compatibilidad pero ya no guardan
// ningún token: devuelven null / no hacen nada.
export function getToken(): string | null { return null; }
export function setToken(_token: string | null): void {
  try { localStorage.removeItem('salonos_token'); localStorage.removeItem('salonos_superadmin_session'); } catch { /* noop */ }
}
export function clearAuth(): void {
  setToken(null);
  try { localStorage.removeItem('salonos_session'); } catch { /* noop */ }
  // Revocar en el servidor (sube token_version): best-effort, sin await,
  // con fetch plano para no reentrar en apiFetch.
  try { fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {}); } catch { /* noop */ }
}

let reloading = false;

/** Igual que fetch, pero siempre manda la cookie HttpOnly. Si el servidor
 *  responde 401 (sesión vencida o revocada) cierra la sesión y recarga una
 *  sola vez, salvo en el propio login (donde el 401 es esperado).
 *  v1.4.0 UX: timeout de 25 s con AbortController (antes un endpoint
 *  colgado dejaba la app esperando para siempre). */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  let res: Response;
  try {
    res = await fetch(input, { ...init, headers, credentials: 'include', signal: ctrl.signal });
  } catch (e: any) {
    clearTimeout(timer);
    if (e?.name === 'AbortError') throw new Error('Tiempo de espera agotado');
    throw e;
  }
  clearTimeout(timer);
  if (res.status === 401 && !input.includes('/api/auth/login') && !reloading) {
    reloading = true;
    clearAuth();
    window.location.reload();
  }
  return res;
}
