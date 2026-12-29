import { json } from '../../../../_lib/catalog.js';
import { isAdmin } from '../../../../_lib/auth.js';
import { sendPurchaseOnce } from '../../../../_lib/purchase.js';

// Confirm toggle ON: status -> Confirmed (Shipped/Delivered are kept), then CAPI Purchase immediately (once only).
export async function onRequestPost({ request, env, params }) {
  if (!(await isAdmin(request, env))) return json({ error: 'login required' }, 401);
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(params.id).first();
  if (!order) return json({ error: 'order not found' }, 404);
  if (order.status === 'Cancelled') return json({ error: 'Cancelled order confirm করা যাবে না' }, 400);
  if (order.status === 'Returned') return json({ error: 'Returned order confirm করা যাবে না' }, 400);
  if (order.status !== 'Confirmed') {
    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE orders SET status=CASE WHEN status IN ('Shipped','Delivered') THEN status ELSE 'Confirmed' END, confirmed_by='admin', confirmed_at=? WHERE id=?")
      .bind(now, params.id).run();
  }
  const r = await sendPurchaseOnce(env, params.id);
  const updated = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(params.id).first();
  return json({ ok: true, ...r, order: updated });
}
