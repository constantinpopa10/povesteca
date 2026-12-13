const TOKEN_KEY = 'povesteca-admin-token';
export const ADMIN_UNAUTHORIZED_EVENT = 'povesteca-admin-unauthorized';

function storage() {
  try { return window.sessionStorage; } catch { return null; }
}

export function getAdminToken() {
  return storage()?.getItem(TOKEN_KEY) || '';
}

export function clearAdminToken() {
  storage()?.removeItem(TOKEN_KEY);
}

export async function adminFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  const token = getAdminToken();
  if (token) headers.set('authorization', `Bearer ${token}`);
  const response = await fetch(url, { ...options, headers });
  if (response.status === 401) {
    clearAdminToken();
    window.dispatchEvent(new Event(ADMIN_UNAUTHORIZED_EVENT));
  }
  return response;
}

export async function getAdminSession() {
  const response = await fetch('/api/admin/session', {
    headers:getAdminToken() ? { authorization:`Bearer ${getAdminToken()}` } : {},
  });
  return response.ok ? response.json() : { configured:false, authenticated:false };
}

export async function loginAdmin(password) {
  const response = await fetch('/api/admin/login', {
    method:'POST', headers:{ 'content-type':'application/json' },
    body:JSON.stringify({ password }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || typeof body.token !== 'string') return { ok:false, error:body.error || 'login_failed' };
  storage()?.setItem(TOKEN_KEY, body.token);
  return { ok:true };
}

export async function logoutAdmin() {
  try { await adminFetch('/api/admin/logout', { method:'POST' }); } catch {}
  clearAdminToken();
}
