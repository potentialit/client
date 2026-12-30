import { priceOrder, normalizePhone, validPhone, json, uid } from '../_lib/catalog.js';
import { sendCapi, metaApiVersion } from '../_lib/capi.js';
import { loadSettings, publicConfig } from '../_lib/settings.js';
import { validFormToken, makeFormToken, clientIp, fakePhone, hasLink, isBlocked, bookOrder } from '../_lib/guard.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  let b; try { b = await request.json(); } catch { return json({ error: 'ভুল তথ্য পাঠানো হয়েছে' }, 400); }
  if (!b || typeof b !== 'object') return json({ error: 'ভুল তথ্য পাঠানো হয়েছে' }, 400);
  if (b.website_hp) return json({ error: 'spam' }, 400); // honeypot
  if (!(await validFormToken(env, b.token)))
    return json({ error: 'পেজটি রিফ্রেশ করে আবার চেষ্টা করুন', code: 'token', token: await makeFormToken(env) }, 400);
  const ip = clientIp(request);
  const ua = request.headers.get('user-agent') || '';

  const name = String(b.name || '').trim().slice(0, 100);
  const phone = normalizePhone(b.phone);
  let address = String(b.address || '').trim().slice(0, 500);
  if (name.length < 2) return json({ error: 'আপনার নাম দিন', field: 'name' }, 400);
  if (!validPhone(phone) || fakePhone(phone)) return json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন', field: 'phone' }, 400);
  if (address.length < 8 || hasLink(address)) return json({ error: 'সম্পূর্ণ ঠিকানা দিন', field: 'address' }, 400);
  if (hasLink(name)) return json({ error: 'আপনার নাম দিন', field: 'name' }, 400);

  const settings = await loadSettings(env);
  let priced;
  try { priced = priceOrder(b.items, settings, b.district); } catch (e) { return json({ error: e.message, field: e.field }, e.status || 400); }
  // The buyer must get exactly the total they saw. Prices may have changed while the page was open.
  if (Number(b.expected_total) !== priced.total)
    return json({ error: 'দাম আপডেট হয়েছে। নতুন সর্বমোট দেখে আবার অর্ডার করুন।', code: 'price', config: await publicConfig(env, settings) }, 409);
  if (priced.district) address += ' — জেলা: ' + priced.district;
  else if (priced.unmatched) address += ' — ⚠️ জেলা মেলেনি, ডেলিভারি ৳' + priced.delivery_charge + ' ধরা হয়েছে';

  // Counted only for valid orders, so typos do not use up the limit.
  const limited = () => json({ error: 'এই মোবাইল বা ইন্টারনেট থেকে একটু আগে একটি অর্ডার এসেছে। আরেকটি অর্ডার কনফার্ম করতে WhatsApp-এ মেসেজ দিন।', code: 'limit' }, 429);
  if (isBlocked(settings.security.blocked, phone, ip)) return limited();
  const unbook = await bookOrder(env, phone, ip, settings.security.ip_limit);
  if (!unbook) return limited();

  const dayAgo = new Date(Date.now() - 24 * 3600e3).toISOString();
  const repeat = await env.DB.prepare('SELECT COUNT(*) c FROM orders WHERE phone=? AND created_at>?').bind(phone, dayAgo).first();

  const id = uid('SB');
  const placeEventId = uid('placeorder');
  const now = new Date().toISOString();
  const str = v => (typeof v === 'string' ? v.slice(0, 1000) : '');
  const utm = b.utm || {}, fbp = str(b.fbp), fbc = str(b.fbc), pageUrl = str(b.page_url);
  try {
    await env.DB.prepare(`INSERT INTO orders
      (id, created_at, name, phone, address, items_json, subtotal, delivery_charge, total, status, note,
       utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid, fbp, fbc, ip, user_agent,
       page_url, place_order_event_id, purchase_event_id, repeat_24h)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(id, now, name, phone, address, JSON.stringify(priced.lines), priced.subtotal,
        priced.delivery_charge, priced.total, 'New', '', str(utm.utm_source), str(utm.utm_medium),
        str(utm.utm_campaign), str(utm.utm_content), str(utm.utm_term), str(b.fbclid), fbp,
        fbc, ip, ua, pageUrl, placeEventId, 'purchase_' + id, repeat && repeat.c ? 1 : 0)
      .run();
  } catch (e) {
    console.error('order not saved', e);
    await unbook().catch(() => {});
    return json({ error: 'অর্ডার সেভ হয়নি, আবার চেষ্টা করুন' }, 500);
  }

  // Runs after the response, so a slow Meta/WhatsApp/webhook never keeps the buyer waiting.
  context.waitUntil(Promise.all([
    sendPlaceOrder(), sendWhatsAppAlert(), sendWebhook(),
  ]));

  // PlaceOrder CAPI (custom event). Failure is logged, never blocks the order.
  async function sendPlaceOrder() {
    let capiLog = '';
    try {
      const r = await sendCapi(env, {
        event_name: 'PlaceOrder', event_id: placeEventId, event_source_url: pageUrl,
        phone, name, ip, ua, fbp, fbc,
        custom_data: { value: priced.total, currency: 'BDT', content_ids: priced.lines.map(l => l.id),
          content_type: 'product', order_id: id,
          contents: priced.lines.map(l => ({ id: l.id, quantity: l.qty, item_price: l.unit_price })) },
      });
      capiLog = JSON.stringify(r).slice(0, 2000);
    } catch (e) { capiLog = 'error: ' + String(e); }
    await env.DB.prepare('UPDATE orders SET place_order_capi_response=? WHERE id=?').bind(capiLog, id).run();
  }

  // Optional order alerts: WhatsApp Cloud API, and a webhook (Telegram/email relay etc.)
  async function sendWhatsAppAlert() {
    if (env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID) {
      try {
        await fetch(`https://graph.facebook.com/${metaApiVersion(env)}/${env.WHATSAPP_PHONE_ID}/messages`, { method:'POST',
          headers:{'content-type':'application/json',authorization:`Bearer ${env.WHATSAPP_TOKEN}`},
          body:JSON.stringify({messaging_product:'whatsapp',to:env.WHATSAPP_ALERT_TO||'8801411466610',type:'text',
            text:{body:`🛒 New order ${id}\n${name} ${phone}\n${address}\nTotal: ${priced.total} tk`}}),signal:AbortSignal.timeout(10000)});
      } catch { /* alert failure never blocks order */ }
    }
  }
  async function sendWebhook() {
    if (env.ORDER_WEBHOOK_URL) {
      try {
        await fetch(env.ORDER_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ order_id: id, name, phone, address, items: priced.lines,
            subtotal: priced.subtotal, delivery_charge: priced.delivery_charge, total: priced.total,
            repeat_24h: !!(repeat && repeat.c), created_at: now }), signal: AbortSignal.timeout(10000) });
      } catch { /* alert failure never blocks order */ }
    }
  }

  return json({ ok: true, order_id: id, place_order_event_id: placeEventId,
    subtotal: priced.subtotal, delivery_charge: priced.delivery_charge, total: priced.total,
    items: priced.lines });
}
