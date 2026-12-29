import { priceOrder, normalizePhone, validPhone, json, uid } from '../_lib/catalog.js';
import { sendCapi } from '../_lib/capi.js';

export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return json({ error: 'ভুল তথ্য পাঠানো হয়েছে' }, 400); }
  if (b.website_hp) return json({ error: 'spam' }, 400); // honeypot
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const ua = request.headers.get('user-agent') || '';

  // Rate limit: max 10 orders / hour / IP
  const hourAgo = new Date(Date.now() - 3600e3).toISOString();
  const rl = await env.DB.prepare('SELECT COUNT(*) c FROM rate_limits WHERE ip=? AND created_at>?').bind(ip, hourAgo).first();
  if (rl && rl.c >= 10) return json({ error: 'অনেকবার চেষ্টা হয়েছে। কল করুন: 01411-466610' }, 429);
  await env.DB.prepare('INSERT INTO rate_limits (ip, created_at) VALUES (?,?)').bind(ip, new Date().toISOString()).run();

  const name = String(b.name || '').trim().slice(0, 100);
  const phone = normalizePhone(b.phone);
  const address = String(b.address || '').trim().slice(0, 500);
  if (name.length < 2) return json({ error: 'আপনার নাম দিন', field: 'name' }, 400);
  if (!validPhone(phone)) return json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন', field: 'phone' }, 400);
  if (address.length < 8) return json({ error: 'সম্পূর্ণ ঠিকানা দিন', field: 'address' }, 400);

  let priced;
  try { priced = priceOrder(b.items); } catch (e) { return json({ error: e.message }, e.status || 400); }

  const dayAgo = new Date(Date.now() - 24 * 3600e3).toISOString();
  const repeat = await env.DB.prepare('SELECT COUNT(*) c FROM orders WHERE phone=? AND created_at>?').bind(phone, dayAgo).first();

  const id = uid('SB');
  const placeEventId = uid('placeorder');
  const now = new Date().toISOString();
  const utm = b.utm || {};
  await env.DB.prepare(`INSERT INTO orders
    (id, created_at, name, phone, address, items_json, subtotal, delivery_charge, total, status, note,
     utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid, fbp, fbc, ip, user_agent,
     page_url, place_order_event_id, purchase_event_id, repeat_24h)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(id, now, name, phone, address, JSON.stringify(priced.lines), priced.subtotal,
      priced.delivery_charge, priced.total, 'New', '', utm.utm_source || '', utm.utm_medium || '',
      utm.utm_campaign || '', utm.utm_content || '', utm.utm_term || '', b.fbclid || '', b.fbp || '',
      b.fbc || '', ip, ua, b.page_url || '', placeEventId, 'purchase_' + id, repeat && repeat.c ? 1 : 0)
    .run();

  // PlaceOrder CAPI (custom event). Failure is logged, never blocks the order.
  let capiLog = '';
  try {
    const r = await sendCapi(env, {
      event_name: 'PlaceOrder', event_id: placeEventId, event_source_url: b.page_url,
      phone, name, ip, ua, fbp: b.fbp, fbc: b.fbc,
      custom_data: { value: priced.total, currency: 'BDT', content_ids: priced.lines.map(l => l.id),
        content_type: 'product', order_id: id,
        contents: priced.lines.map(l => ({ id: l.id, quantity: l.qty, item_price: l.unit_price })) },
    });
    capiLog = JSON.stringify(r).slice(0, 2000);
  } catch (e) { capiLog = 'error: ' + String(e); }
  await env.DB.prepare('UPDATE orders SET place_order_capi_response=? WHERE id=?').bind(capiLog, id).run();

  // Optional order alert webhook (Telegram/email relay etc.)
  if (env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID) {
    try {
      await fetch(`https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_ID}/messages`, { method:'POST',
        headers:{'content-type':'application/json',authorization:`Bearer ${env.WHATSAPP_TOKEN}`},
        body:JSON.stringify({messaging_product:'whatsapp',to:env.WHATSAPP_ALERT_TO||'8801411466610',type:'text',
          text:{body:`🛒 New order ${id}\n${name} ${phone}\n${address}\nTotal: ${priced.total} tk`}})});
    } catch { /* alert failure never blocks order */ }
  }
  if (env.ORDER_WEBHOOK_URL) {
    try {
      await fetch(env.ORDER_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ order_id: id, name, phone, address, items: priced.lines,
          subtotal: priced.subtotal, delivery_charge: priced.delivery_charge, total: priced.total,
          repeat_24h: !!(repeat && repeat.c), created_at: now }) });
    } catch { /* alert failure never blocks order */ }
  }

  return json({ ok: true, order_id: id, place_order_event_id: placeEventId,
    subtotal: priced.subtotal, delivery_charge: priced.delivery_charge, total: priced.total,
    items: priced.lines });
}
