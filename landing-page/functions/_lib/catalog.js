import { GUR_KG } from './settings.js';
import { DISTRICTS } from './districts.js';

const fail = (msg, extra) => { throw Object.assign(new Error(msg), { status: 400 }, extra); };
// The server decides every price; totals from the browser are only compared with this result.
// items: [{id, qty}] -> validated lines + totals, or throws Error with .status (and .field)
export function priceOrder(items, settings, districtId) {
  if (!Array.isArray(items) || !items.length) fail('কমপক্ষে একটি পণ্য সিলেক্ট করুন');
  const lines = [];
  const seen = new Set();
  let subtotal = 0, gurKg = 0;
  for (const it of items) {
    const p = it && settings.products.find(x => x.active && x.id === it.id);
    const qty = Number(it && it.qty);
    if (!p || seen.has(p.id) || !Number.isInteger(qty) || qty < 1 || qty > 20) fail('ভুল পণ্য বা পরিমাণ');
    if (p.id === 'combo' && qty !== 1) fail('কম্বো একবারই নেওয়া যাবে');
    seen.add(p.id);
    lines.push({ id: p.id, name: p.name, qty, unit_price: p.price, line_total: p.price * qty });
    subtotal += p.price * qty;
    gurKg += GUR_KG[p.id] * qty;
  }
  const district = DISTRICTS.find(d => d[0] === districtId) || null;
  const d = settings.delivery, free = gurKg >= d.free_kg;
  // No district found in the address (often a spelling mistake): the Dhaka charge, and the order is marked.
  const unmatched = !free && !district;
  const delivery = free ? 0 : unmatched || district[0] === 'dhaka' ? d.inside : d.outside;
  return { lines, subtotal, delivery_charge: delivery, total: subtotal + delivery, gurKg, district: district ? district[1] : '', unmatched };
}

export function normalizePhone(raw) {
  const bn = '০১২৩৪৫৬৭৮৯';
  let s = String(raw || '').replace(/[০-৯]/g, d => bn.indexOf(d)).replace(/[\s\-()]/g, '');
  if (s.startsWith('+88')) s = s.slice(3);
  else if (s.startsWith('88') && s.length === 13) s = s.slice(2);
  return s;
}
export const validPhone = s => /^01[3-9][0-9]{8}$/.test(s);
export const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...extra } });
export const uid = p => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
