import { json } from '../../_lib/catalog.js';
import { makeSession, sessionCookie } from '../../_lib/auth.js';
export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return json({ error: 'ADMIN_PASSWORD / SESSION_SECRET env set করা হয়নি' }, 500);
  const b = (await request.json().catch(() => null)) || {};
  if (env.ADMIN_EMAIL && String(b.email||'').trim().toLowerCase() !== env.ADMIN_EMAIL.trim().toLowerCase()) return json({ error: 'ভুল ইমেইল' }, 401);
  if (String(b.password || '') !== env.ADMIN_PASSWORD) return json({ error: 'ভুল পাসওয়ার্ড' }, 401);
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(await makeSession(env)) });
}
