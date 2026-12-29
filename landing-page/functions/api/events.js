import { json } from '../_lib/catalog.js';
import { sendCapi } from '../_lib/capi.js';
import { clientIp } from '../_lib/guard.js';

// Server-side mirror of browser Pixel events (same event_id -> Meta deduplicates).
// PlaceOrder is sent by /api/orders and Purchase only by admin confirm; neither is accepted here.
const ALLOWED = new Set(['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Contact']);
// Other websites must not be able to send events into our Pixel.
function foreign(request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  let host; try { host = new URL(origin).hostname; } catch { return true; }
  return host !== new URL(request.url).hostname && !/(^|\.)(sobarbazar\.com\.bd|sobarbazar-gur-git\.pages\.dev)$/.test(host);
}
export async function onRequestPost({ request, env }) {
  if (foreign(request)) return json({ error: 'forbidden' }, 403);
  let b; try { b = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  if (!b || !ALLOWED.has(b.event_name) || !b.event_id) return json({ error: 'event not allowed' }, 400);
  try {
    const r = await sendCapi(env, {
      event_name: b.event_name, event_id: String(b.event_id).slice(0, 100),
      event_source_url: b.page_url, ip: clientIp(request),
      ua: request.headers.get('user-agent'), fbp: b.fbp, fbc: b.fbc,
      custom_data: b.custom_data || {},
    });
    return json({ ok: !!r.ok, skipped: !!r.skipped });
  } catch (e) { return json({ ok: false, error: String(e) }); } // never break the page
}
