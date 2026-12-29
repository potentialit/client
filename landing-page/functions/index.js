import { publicConfig } from './_lib/settings.js';

// Serves public/index.html with the current products, prices, videos and Pixel ID already inside,
// so visitors never see an old price and the Pixel starts without waiting for another request.
// If anything fails, the plain page is served and loads the same data from /api/config.
const bn = n => n.toLocaleString('bn-BD');
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function page({ request, env }) {
  const asset = await env.ASSETS.fetch(new Request(new URL('/', request.url))); // no If-None-Match: a full page every time
  if (!asset.ok) return asset;
  const html = await asset.text();
  const headers = new Headers(asset.headers);
  for (const h of ['etag', 'last-modified', 'content-length', 'content-encoding']) headers.delete(h);
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'private, no-cache');
  let out = html;
  try {
    const cfg = await publicConfig(env);
    const main = cfg.products[0];
    const offer = `${main.name} ${bn(main.price)} টাকা`;
    const json = JSON.stringify(cfg).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    out = html.replace('/*CFG*/null', () => json)
      .replaceAll('৩ কেজি কম্বো ১,৪৯০ টাকা', () => esc(offer)); // title, description and link preview
  } catch (e) { console.error('page config failed', e); }
  return new Response(out, { status: 200, headers });
}
export const onRequestGet = page;
export const onRequestHead = async ctx => { const r = await page(ctx); return new Response(null, { status: r.status, headers: r.headers }); };
