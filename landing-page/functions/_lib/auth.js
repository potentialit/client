// Admin session: HMAC-signed cookie. Env: ADMIN_PASSWORD, SESSION_SECRET.
const enc = new TextEncoder();
export async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export async function makeSession(env) {
  const exp = Date.now() + 7 * 24 * 3600 * 1000;
  const payload = `admin.${exp}`;
  return `${payload}.${await hmac(env.SESSION_SECRET || '', payload)}`;
}
export async function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return false;
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)sb_admin=([^;]+)/);
  if (!m) return false;
  let parts; try { parts = decodeURIComponent(m[1]).split('.'); } catch { return false; }
  if (parts.length !== 3 || parts[0] !== 'admin' || Number(parts[1]) < Date.now()) return false;
  const expected = await hmac(env.SESSION_SECRET, `admin.${parts[1]}`);
  return expected === parts[2];
}
export const sessionCookie = v =>
  `sb_admin=${encodeURIComponent(v)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${7 * 24 * 3600}`;
