import { json } from '../_lib/catalog.js';
import { sendCapi } from '../_lib/capi.js';

// Server-side mirror of browser Pixel events (same event_id -> Meta deduplicates).
// PlaceOrder is sent by /api/orders and Purchase only by admin confirm; neither is accepted here.
const ALLOWED = new Set(['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Contact']);
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  if (!b || !ALLOWED.has(b.event_name) || !b.event_id) return json({ error: 'event not allowed' }, 400);
  try {
    const r = await sendCapi(env, {
      event_name: b.event_name, event_id: String(b.event_id).slice(0, 100),
      event_source_url: b.page_url, ip: request.headers.get('cf-connecting-ip'),
      ua: request.headers.get('user-agent'), fbp: b.fbp, fbc: b.fbc,
      custom_data: b.custom_data || {},
    });
    return json({ ok: !!r.ok, skipped: !!r.skipped });
  } catch (e) { return json({ ok: false, error: String(e) }); } // never break the page
}
