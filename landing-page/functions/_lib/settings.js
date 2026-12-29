import { DISTRICTS, DHAKA_AREAS } from './districts.js';
import { makeFormToken } from './guard.js';

// What the owner can change in /admin (Settings). Saved as one JSON row in D1; these are the defaults.
export const DEFAULTS = {
  hero: {
    banner: '🎁 ৩ কেজিতে ফ্রি ডেলিভারি + পিঠার চাল',
    title: 'শীতের খাঁটি খেজুরের গুড়\nসরাসরি রাজশাহী থেকে',
    subtitle: 'ফিটকিরি নেই · ইউরিয়া নেই · হাইড্রোস নেই · বাড়তি চিনি বা ময়দা নেই',
    image: 'https://cdn.sohozpro.com/5235a6f4-e7d3-46eb-bf95-31c6ca0c8203/1798096034273-30c3dfec.webp',
  },
  // Product ids go to Meta as content_ids, so they never change.
  products: [
    { id: 'combo', name: '৩ কেজি কম্বো', desc: 'ঝোলা ১কেজি + পাটালি ১কেজি + চকলেট ১কেজি', note: 'তিন ধরনের স্বাদ একসাথে — সবচেয়ে বেশি বিক্রিত', offer: '🎁 ফ্রি ডেলিভারি + পিঠার চাল', price: 1490, old_price: 1547, active: true },
    { id: 'jhola', name: 'নলেন ঝোলা গুড়', desc: 'রুটি, পায়েস, পিঠায় সেরা', note: '', offer: '', price: 499, old_price: 0, active: true },
    { id: 'patali', name: 'পাটালি গুড়', desc: 'সরাসরি খাওয়া আর চায়ে', note: '', offer: '', price: 499, old_price: 0, active: true },
    { id: 'chocolate', name: 'চকলেট গুড়', desc: 'ভাপা পিঠা আর চায়ে দারুণ', note: '', offer: '', price: 549, old_price: 0, active: true },
    { id: 'atap', name: 'আতপ চালের গুড়া', desc: 'পিঠার জন্য একসাথে নিন', note: '', offer: '', price: 75, old_price: 0, active: true },
  ],
  delivery: { inside: 70, outside: 120, free_kg: 3, gift: 'পিঠার চাল' },
  // stop: loop at this second (before YouTube's end-screen cards); 0 = play to the end
  videos: [
    { yt: 'KcNy4WznWbQ', title: 'তামজিদ হাসান', subtitle: 'জনপ্রিয় ইসলামী কণ্ঠশিল্পী', shape: 'wide', stop: 30 },
    { yt: '9EWEHfD6zw4', title: 'মহিউদ্দিন খান', subtitle: 'আমাদের গুড় খেয়ে মুগ্ধ', shape: 'wide', stop: 0 },
    { yt: 'qZOjwxC7BpA', title: 'গুড় নিয়ে কাড়াকাড়ি', subtitle: 'এত স্বাদ যে সবাই একসাথে', shape: 'tall', stop: 0 },
    { yt: 'zoLImexZM-k', title: 'সবারবাজার পরিবার', subtitle: 'একসাথে গুড় খাওয়ার আনন্দ', shape: 'tall', stop: 0 },
  ],
  // Private: never sent to the page. ip_limit = orders per hour from one IP (0 = no IP limit).
  security: { ip_limit: 1, blocked: '' },
};
// Kilograms of gur in one unit; decides free delivery. Fixed in code because the products are.
export const GUR_KG = { combo: 3, jhola: 1, patali: 1, chocolate: 1, atap: 0 };

export async function loadSettings(env) {
  let row = null;
  try { row = await env.DB.prepare("SELECT value FROM settings WHERE key='site'").first(); }
  catch (e) { if (!/no such table/i.test(String(e && e.message) + (e && e.cause ? e.cause.message : ''))) throw e; } // never show default prices because of a database hiccup
  return cleanSettings(row ? JSON.parse(row.value) : DEFAULTS); // no table or row yet: nothing was saved in /admin
}
export async function saveSettings(env, input) {
  const clean = cleanSettings(input);
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)').run();
  await env.DB.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('site',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at")
    .bind(JSON.stringify(clean), new Date().toISOString()).run();
  return clean;
}

const bad = msg => { throw Object.assign(new Error(msg), { status: 400 }); };
const text = (v, max) => String(v ?? '').trim().slice(0, max);
function whole(v, min, max, label) {
  const n = v === '' || v === null || v === undefined ? NaN : Number(v);
  if (!Number.isInteger(n) || n < min || n > max) bad(`${label}: ${min} থেকে ${max} এর মধ্যে পূর্ণ সংখ্যা দিন`);
  return n;
}
export function youtubeId(v) {
  const s = String(v || '').trim();
  const m = s.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/) || s.match(/^([\w-]{11})$/);
  return m ? m[1] : '';
}
// Returns a complete, valid settings object or throws an Error with a message for the admin.
export function cleanSettings(s) {
  if (!s || typeof s !== 'object') bad('ভুল তথ্য');
  const hero = s.hero || {}, d = s.delivery || {}, sec = s.security || {};
  const image = text(hero.image, 500);
  if (!/^https:\/\/[^\s"'<>]+$/.test(image)) bad('হেডিং ছবির লিংক https:// দিয়ে শুরু হতে হবে');
  if (!text(hero.title, 200)) bad('হেডিং খালি রাখা যাবে না');
  const products = DEFAULTS.products.map(def => {
    const p = (Array.isArray(s.products) && s.products.find(x => x && x.id === def.id)) || def;
    const name = text(p.name, 80);
    if (!name) bad('পণ্যের নাম খালি রাখা যাবে না');
    return { id: def.id, name, desc: text(p.desc, 160), note: text(p.note, 160), offer: text(p.offer, 160),
      price: whole(p.price, 1, 100000, name + ' দাম'), old_price: whole(p.old_price || 0, 0, 100000, name + ' আগের দাম'),
      active: p.active !== false };
  });
  if (!products.some(p => p.active)) bad('কমপক্ষে একটি পণ্য চালু রাখুন');
  const list = Array.isArray(s.videos) ? s.videos : [];
  if (list.length > 12) bad('সর্বোচ্চ ১২টি ভিডিও দেওয়া যাবে');
  const videos = list.map((v, i) => {
    const yt = youtubeId(v && v.yt);
    if (!yt) bad(`ভিডিও ${i + 1}: সঠিক YouTube লিংক দিন`);
    return { yt, title: text(v.title, 80), subtitle: text(v.subtitle, 120), shape: v.shape === 'tall' ? 'tall' : 'wide',
      stop: whole(v.stop || 0, 0, 7200, `ভিডিও ${i + 1} থামার সময়`) };
  });
  return {
    hero: { banner: text(hero.banner, 160), title: text(hero.title, 200), subtitle: text(hero.subtitle, 300), image },
    products,
    delivery: { inside: whole(d.inside, 0, 5000, 'ঢাকার ভিতরে চার্জ'), outside: whole(d.outside, 0, 5000, 'ঢাকার বাইরে চার্জ'),
      free_kg: whole(d.free_kg, 1, 100, 'ফ্রি ডেলিভারির কেজি'), gift: text(d.gift, 60) },
    videos,
    security: { ip_limit: whole(sec.ip_limit ?? 1, 0, 100, 'এক IP থেকে ঘণ্টায় অর্ডার'), blocked: text(sec.blocked, 5000) },
  };
}

// Everything the page needs. The Pixel ID is public; the CAPI token and `security` never leave the server.
export async function publicConfig(env, settings) {
  const { security, ...site } = settings || await loadSettings(env); // eslint-disable-line no-unused-vars
  return { ...site, products: site.products.filter(p => p.active).map(p => ({ ...p, kg: GUR_KG[p.id] })),
    pixel_id: env.META_PIXEL_ID || null, token: await makeFormToken(env), districts: DISTRICTS, dhaka_areas: DHAKA_AREAS };
}
