import { json } from '../../../../_lib/catalog.js';
import { isAdmin } from '../../../../_lib/auth.js';
import { sendPurchaseOnce } from '../../../../_lib/purchase.js';

// Retry a Failed Purchase send. Blocked server-side if already Sent.
export async function onRequestPost({ request, env, params }) {
  if (!(await isAdmin(request, env))) return json({ error: 'login required' }, 401);
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(params.id).first();
  if (!order) return json({ error: 'order not found' }, 404);
  if (!order.confirmed_at || ['New', 'Cancelled', 'Returned'].includes(order.status)) return json({ error: 'আগে Confirm করুন' }, 400);
  const r = await sendPurchaseOnce(env, params.id);
  const updated = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(params.id).first();
  return json({ ok: true, ...r, order: updated });
}
