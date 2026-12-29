// Fake-order protection.
import { hmac } from './auth.js';

const secret = env => env.SESSION_SECRET || '';
// Signed page-load time. An order must bring one that is 3 seconds to 24 hours old, so a script
// that only posts to /api/orders is refused, while a person never notices.
export async function makeFormToken(env, now = Date.now()) {
  return secret(env) ? `${now}.${await hmac(secret(env), 'form.' + now)}` : '';
}
export async function validFormToken(env, token) {
  if (!secret(env)) return true;
  const [ts, sig] = String(token || '').split('.');
  const age = Date.now() - Number(ts);
  return !!sig && age >= 3000 && age <= 24 * 3600e3 && sig === await hmac(secret(env), 'form.' + ts);
}

// The visitor's own IP, or '' when only a shared proxy address is known
// (Cloudflare shows 2a06:98c0:3600::103 for every visitor when another Worker forwards the request).
export function clientIp(request) {
  const shared = ip => !ip || ip.toLowerCase().startsWith('2a06:98c0:3600:');
  const h = n => (request.headers.get(n) || '').split(',')[0].trim();
  return [h('cf-connecting-ip'), h('x-real-ip'), h('x-forwarded-for')].find(ip => !shared(ip)) || '';
}
// One home or phone gets a whole IPv6 /64, so count that as one address.
export function ipKey(ip) {
  if (!ip.includes(':')) return ip;
  const [a, b] = ip.toLowerCase().split('::');
  const head = a ? a.split(':') : [], tail = b ? b.split(':') : [];
  const full = b === undefined ? head : [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail];
  return full.slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

const SEQ = '01234567890123456789', REV = '98765432109876543210';
export function fakePhone(phone) { // 01711111111, 01712345678 ...
  const last = phone.slice(3);
  return /^(\d)\1+$/.test(last) || SEQ.includes(last) || REV.includes(last);
}
export const hasLink = s => /https?:|www\.|<\/?[a-z]|\.(com|net|org|ru|xyz|top)\b/i.test(s);
export function isBlocked(list, phone, ip) {
  return String(list || '').split(/[\s,;]+/).filter(Boolean).some(x => x === ip || x.replace(/^\+?88(?=01)/, '') === phone);
}

const HOUR = 3600e3;
// Books one order for this phone and IP. One SQL statement, so two orders sent at the same moment cannot both pass.
// Returns a function that gives the booking back (when saving the order fails), or null when the limit is reached.
export async function bookOrder(env, phone, ip, ipLimit) {
  const now = new Date().toISOString(), since = new Date(Date.now() - HOUR).toISOString();
  const pk = 'ph:' + phone, ik = ip ? ipKey(ip) : '';
  const limit = ik && ipLimit > 0 ? ipLimit : 1e9;
  const r = await env.DB.prepare(`INSERT INTO rate_limits (ip, created_at)
    SELECT k, ? FROM (SELECT ? AS k UNION ALL SELECT ?)
    WHERE (SELECT COUNT(*) FROM rate_limits WHERE ip=? AND created_at>?) < 1
      AND (SELECT COUNT(*) FROM rate_limits WHERE ip=? AND created_at>?) < ?`)
    .bind(now, pk, ik || 'none', pk, since, ik || 'none', since, limit).run();
  if (!r.meta || !r.meta.changes) return null;
  return () => env.DB.prepare('DELETE FROM rate_limits WHERE created_at=? AND ip IN (?,?)').bind(now, pk, ik || 'none').run();
}

// Admin login: at most 10 wrong passwords per hour from one IP.
export async function loginAllowed(env, ip) {
  const r = await env.DB.prepare('SELECT COUNT(*) c FROM rate_limits WHERE ip=? AND created_at>?')
    .bind('login:' + ip, new Date(Date.now() - HOUR).toISOString()).first();
  return !r || r.c < 10;
}
export const loginFailed = (env, ip) =>
  env.DB.prepare('INSERT INTO rate_limits (ip, created_at) VALUES (?,?)').bind('login:' + ip, new Date().toISOString()).run();
