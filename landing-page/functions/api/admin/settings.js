import { json } from '../../_lib/catalog.js';
import { isAdmin } from '../../_lib/auth.js';
import { loadSettings, saveSettings } from '../../_lib/settings.js';

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: 'login required' }, 401);
  return json({ settings: await loadSettings(env) });
}
export async function onRequestPut({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: 'login required' }, 401);
  const b = await request.json().catch(() => null);
  try { return json({ ok: true, settings: await saveSettings(env, b) }); }
  catch (e) { return json({ error: e.status ? e.message : 'Save হয়নি, আবার চেষ্টা করুন' }, e.status || 500); }
}
