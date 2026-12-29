import { json } from '../_lib/catalog.js';
// Public config for the page. Pixel ID is public; the CAPI token never leaves the server.
export const onRequestGet = ({ env }) => json({ pixel_id: env.META_PIXEL_ID || null });
