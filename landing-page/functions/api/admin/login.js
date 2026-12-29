import { json } from '../../_lib/catalog.js';
import { makeSession, sessionCookie } from '../../_lib/auth.js';
import { clientIp, loginAllowed, loginFailed } from '../../_lib/guard.js';
export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return json({ error: 'ADMIN_PASSWORD / SESSION_SECRET env set করা হয়নি' }, 500);
  const ip = clientIp(request);
  if (!(await loginAllowed(env, ip))) return json({ error: 'অনেকবার ভুল হয়েছে। ১ ঘণ্টা পর চেষ্টা করুন।' }, 429);
  const b = (await request.json().catch(() => null)) || {};
  const emailOk = !env.ADMIN_EMAIL || String(b.email || '').trim().toLowerCase() === env.ADMIN_EMAIL.trim().toLowerCase();
  if (!emailOk || String(b.password || '') !== env.ADMIN_PASSWORD) {
    await loginFailed(env, ip);
    return json({ error: emailOk ? 'ভুল পাসওয়ার্ড' : 'ভুল ইমেইল' }, 401);
  }
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(await makeSession(env)) });
}
