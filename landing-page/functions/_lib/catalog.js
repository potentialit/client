// Server-side source of truth for prices. Never trust totals from the browser.
export const PRODUCTS = {
  combo:     { id: 'combo',     name: '৩ কেজি কম্বো (ঝোলা+পাটালি+চকলেট)', price: 1490, gurKg: 3 },
  jhola:     { id: 'jhola',     name: 'নলেন ঝোলা গুড়',  price: 499, gurKg: 1 },
  patali:    { id: 'patali',    name: 'পাটালি গুড়',      price: 499, gurKg: 1 },
  chocolate: { id: 'chocolate', name: 'চকলেট গুড়',       price: 549, gurKg: 1 },
  atap:      { id: 'atap',      name: 'আতপ চালের গুড়া',  price: 75,  gurKg: 0 },
};
export const DELIVERY = { charge: 120, freeAtGurKg: 3 }; // 3kg+ gur = free delivery + pithar chal

export function priceOrder(items) {
  // items: [{id, qty}] -> validated lines + totals, or throws Error with .status
  if (!Array.isArray(items) || !items.length) throw Object.assign(new Error('কমপক্ষে একটি পণ্য সিলেক্ট করুন'), { status: 400 });
  const lines = [];
  const seen = new Set();
  let subtotal = 0, gurKg = 0;
  for (const it of items) {
    const p = it && Object.hasOwn(PRODUCTS, it.id) ? PRODUCTS[it.id] : null;
    const qty = Number(it && it.qty);
    if (!p || seen.has(p.id) || !Number.isInteger(qty) || qty < 1 || qty > 20)
      throw Object.assign(new Error('ভুল পণ্য বা পরিমাণ'), { status: 400 });
    if (p.id === 'combo' && qty !== 1)
      throw Object.assign(new Error('কম্বো একবারই নেওয়া যাবে'), { status: 400 });
    seen.add(p.id);
    lines.push({ id: p.id, name: p.name, qty, unit_price: p.price, line_total: p.price * qty });
    subtotal += p.price * qty;
    gurKg += p.gurKg * qty;
  }
  const delivery = gurKg >= DELIVERY.freeAtGurKg ? 0 : DELIVERY.charge;
  return { lines, subtotal, delivery_charge: delivery, total: subtotal + delivery, gurKg };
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
