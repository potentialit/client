import { sendCapi } from './capi.js';

// Sends the Meta Purchase for a confirmed order exactly once.
// Atomic claim: only one caller can move purchase_status NULL/Failed -> Sending,
// so double-clicks / refresh / parallel retries cannot send a second Purchase.
export async function sendPurchaseOnce(env, orderId) {
  const claim = await env.DB.prepare(
    `UPDATE orders SET purchase_status='Sending'
     WHERE id=? AND purchase_sent_at IS NULL AND (purchase_status IS NULL OR purchase_status='Failed')`
  ).bind(orderId).run();
  if (!claim.meta || claim.meta.changes !== 1) {
    const o = await env.DB.prepare('SELECT purchase_status, purchase_sent_at FROM orders WHERE id=?').bind(orderId).first();
    return { already: true, purchase_status: o && o.purchase_status, purchase_sent_at: o && o.purchase_sent_at };
  }
  const o = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(orderId).first();
  let items = []; try { items = JSON.parse(o.items_json); } catch { /* keep empty */ }
  let result;
  try {
    result = await sendCapi(env, {
      event_name: 'Purchase', event_id: o.purchase_event_id || ('purchase_' + o.id),
      event_source_url: o.page_url || 'https://gur.sobarbazar.com.bd/',
      // Buyer's saved signals — never the admin's.
      phone: o.phone, name: o.name, ip: o.ip, ua: o.user_agent, fbp: o.fbp, fbc: o.fbc,
      custom_data: { value: o.total, currency: 'BDT', order_id: o.id,
        content_ids: items.map(i => i.id), content_type: 'product',
        contents: items.map(i => ({ id: i.id, quantity: i.qty, item_price: i.unit_price })) },
    });
  } catch (e) { result = { ok: false, error: String(e) }; }
  const log = JSON.stringify(result).slice(0, 2000);
  if (result.ok) {
    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE orders SET purchase_status='Sent', purchase_sent_at=?, purchase_capi_response=? WHERE id=?")
      .bind(now, log, orderId).run();
    return { sent: true, purchase_status: 'Sent', purchase_sent_at: now };
  }
  await env.DB.prepare("UPDATE orders SET purchase_status='Failed', purchase_capi_response=? WHERE id=?")
    .bind(log, orderId).run();
  return { sent: false, purchase_status: 'Failed', detail: result };
}
