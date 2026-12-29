// Meta Conversions API sender. A Meta failure must never block an order/status change:
// callers catch errors and log the response.
async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export const metaApiVersion = env => env.META_API_VERSION || 'v26.0';

export async function sendCapi(env, ev) {
  // ev: {event_name, event_id, event_source_url, phone, name, ip, ua, fbp, fbc, custom_data}
  const pixelId = env.META_PIXEL_ID, token = env.META_CAPI_TOKEN;
  if (!pixelId || !token) return { skipped: true, reason: 'META_PIXEL_ID / META_CAPI_TOKEN not set' };
  const version = metaApiVersion(env);
  const user_data = { country: [await sha256('bd')] };
  if (ev.phone) user_data.ph = [await sha256('88' + ev.phone)]; // 8801XXXXXXXXX
  if (ev.name) user_data.fn = [await sha256(String(ev.name).trim().toLowerCase().split(/\s+/)[0])]; // first name only
  if (ev.ip) user_data.client_ip_address = ev.ip;
  if (ev.ua) user_data.client_user_agent = ev.ua;
  if (ev.fbp) user_data.fbp = ev.fbp;
  if (ev.fbc) user_data.fbc = ev.fbc;
  const body = {
    data: [{
      event_name: ev.event_name,
      event_time: Math.floor(Date.now() / 1000),
      event_id: ev.event_id,
      action_source: 'website',
      event_source_url: ev.event_source_url || 'https://gur.sobarbazar.com.bd/',
      user_data,
      custom_data: ev.custom_data || {},
    }],
  };
  if (env.META_TEST_EVENT_CODE) body.test_event_code = env.META_TEST_EVENT_CODE;
  const res = await fetch(`https://graph.facebook.com/${version}/${pixelId}/events?access_token=${encodeURIComponent(token)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text();
  let parsed; try { parsed = JSON.parse(text); } catch { parsed = { raw: text }; }
  return { ok: res.ok, status: res.status, response: parsed };
}
