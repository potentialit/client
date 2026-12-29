import { json } from '../../../../_lib/catalog.js';
import { isAdmin } from '../../../../_lib/auth.js';
const STATUSES = ['New', 'Confirmed', 'Shipped', 'Delivered', 'Returned', 'Cancelled'];

// Edit total/note/status. 'Confirmed' is blocked here on purpose: use the Confirm
// toggle endpoint so the Meta Purchase event always fires exactly once.
// Exception: if Purchase was already sent, moving back to 'Confirmed' is safe.
export async function onRequestPatch({ request, env, params }) {
  if (!(await isAdmin(request, env))) return json({ error: 'login required' }, 401);
  const b = (await request.json().catch(() => null)) || {};
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(params.id).first();
  if (!order) return json({ error: 'order not found' }, 404);
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) return json({ error: 'bad status' }, 400);
    if (b.status === 'Confirmed' && order.status !== 'Confirmed' && !order.purchase_sent_at)
      return json({ error: 'Confirm toggle ব্যবহার করুন (Purchase event সহ)' }, 400);
    await env.DB.prepare('UPDATE orders SET status=? WHERE id=?').bind(b.status, params.id).run();
  }
  if (b.total !== undefined) {
    if (order.purchase_sent_at) return json({ error: 'Purchase পাঠানো হয়ে গেছে, total বদলানো যাবে না' }, 400);
    const t = b.total === null || b.total === '' ? NaN : Number(b.total);
    if (!Number.isFinite(t) || t < 0) return json({ error: 'bad total' }, 400);
    await env.DB.prepare('UPDATE orders SET total=? WHERE id=?').bind(Math.round(t), params.id).run();
  }
  if (b.note !== undefined)
    await env.DB.prepare('UPDATE orders SET note=? WHERE id=?').bind(String(b.note).slice(0, 1000), params.id).run();
  const updated = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(params.id).first();
  return json({ ok: true, order: updated });
}
