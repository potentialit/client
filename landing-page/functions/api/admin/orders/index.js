import { json } from '../../../_lib/catalog.js';
import { isAdmin } from '../../../_lib/auth.js';

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: 'login required' }, 401);
  const u = new URL(request.url);
  const q = (u.searchParams.get('q') || '').trim();
  const status = u.searchParams.get('status') || '';
  const from = u.searchParams.get('from') || '';
  const to = u.searchParams.get('to') || '';
  let sql = 'SELECT * FROM orders WHERE 1=1'; const args = [];
  if (q) { sql += ' AND (name LIKE ? OR phone LIKE ? OR id LIKE ?)'; args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (status) { sql += ' AND status=?'; args.push(status); }
  if (from) { sql += ' AND created_at>=?'; args.push(from); }
  if (to) { sql += ' AND created_at<=?'; args.push(to + 'T23:59:59Z'); }
  sql += ' ORDER BY created_at DESC LIMIT 500';
  const { results } = await env.DB.prepare(sql).bind(...args).all();

  if (u.searchParams.get('format') === 'csv') {
    const cols = ['id','created_at','name','phone','address','items_json','subtotal','delivery_charge','total','status','note','utm_source','utm_medium','utm_campaign','repeat_24h','purchase_status','purchase_sent_at','confirmed_by','confirmed_at'];
    const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const csv = [cols.join(','), ...results.map(r => cols.map(c => esc(r[c])).join(','))].join('\n');
    return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="sobarbazar-orders.csv"' } });
  }
  return json({ orders: results });
}
