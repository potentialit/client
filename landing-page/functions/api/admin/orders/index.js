import { json } from '../../../_lib/catalog.js';
import { isAdmin } from '../../../_lib/auth.js';

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: 'login required' }, 401);
  const u = new URL(request.url);
  const q = (u.searchParams.get('q') || '').trim();
  const status = u.searchParams.get('status') || '';
  const day = v => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') && !isNaN(Date.parse(v)) ? v : '');
  // Filter days are Bangladesh days (UTC+6); created_at is stored in UTC.
  const from = day(u.searchParams.get('from'));
  const to = day(u.searchParams.get('to'));
  const csvExport = u.searchParams.get('format') === 'csv';
  let where = ' WHERE 1=1'; const args = [];
  if (q) { where += ' AND (name LIKE ? OR phone LIKE ? OR id LIKE ?)'; args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (status) { where += ' AND status=?'; args.push(status); }
  if (from) { where += ' AND created_at>=?'; args.push(new Date(from + 'T00:00:00+06:00').toISOString()); }
  if (to) { where += ' AND created_at<=?'; args.push(new Date(to + 'T23:59:59.999+06:00').toISOString()); }
  const sql = 'SELECT * FROM orders' + where + ' ORDER BY created_at DESC' + (csvExport ? '' : ' LIMIT 500');
  const { results } = await env.DB.prepare(sql).bind(...args).all();

  if (csvExport) {
    const cols = ['id','created_at','name','phone','address','items_json','subtotal','delivery_charge','total','status','note','utm_source','utm_medium','utm_campaign','repeat_24h','purchase_status','purchase_sent_at','confirmed_by','confirmed_at'];
    // Leading ' stops Excel from running customer text such as "=..." as a formula.
    const esc = v => '"' + String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"';
    const csv = [cols.join(','), ...results.map(r => cols.map(c => esc(r[c])).join(','))].join('\n');
    return new Response('\ufeff' + csv, // BOM: Excel needs it to show Bangla
      { headers: { 'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="sobarbazar-orders.csv"' } });
  }
  const count = await env.DB.prepare('SELECT COUNT(*) c FROM orders' + where).bind(...args).first();
  return json({ orders: results, total: count.c });
}
