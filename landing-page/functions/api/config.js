import { json } from '../_lib/catalog.js';
import { publicConfig } from '../_lib/settings.js';
// Current products, prices, videos and Pixel ID, plus a fresh form token. Used when the page needs them again.
export const onRequestGet = async ({ env }) => json(await publicConfig(env), 200, { 'cache-control': 'no-store' });
