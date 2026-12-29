# SobarBazar Gur Landing — Phase 1

Repo: **github.com/potentialit/client**, everything for this site lives inside the
**`landing-page/`** folder. Do not touch other files in the client repo.

Stack: Cloudflare Pages (`landing-page/public/`) + Pages Functions
(`landing-page/functions/`) + D1 (binding `DB`). Push to GitHub → Cloudflare
Pages auto-deploys (refresh = redeploy latest commit).

What it does: landing page (combo 3kg ৳1,490, jhola ৳499, patali ৳499,
chocolate ৳549, atap ৳75, call/WhatsApp +8801411466610), orders saved to D1,
Meta Pixel + CAPI (PageView / ViewContent / AddToCart / InitiateCheckout /
**PlaceOrder** custom / Contact), admin CMS at `/admin` with Confirm toggle
that sends the Meta **Purchase** (CAPI only, exactly once) when staff confirm
after calling the buyer. The website never fires Purchase.

Products, prices, offers, delivery charges, heading and videos are edited in
`/admin` → "দাম, অফার ও ভিডিও" and saved in the D1 table `settings` (created by the
first save). Defaults: `functions/_lib/settings.js`. `functions/index.js` writes the
current values and the Pixel ID into the page; the server prices every order again.

Delivery: 3kg+ gur = free + pithar chal; below that ৳70 in Dhaka district and ৳120
elsewhere. The page finds the district in the typed address
(`functions/_lib/districts.js`: 64 districts with Bangla/English spellings). When none
matches, the Dhaka charge is used, the buyer sees a note about the spelling, and the
order's address is marked "জেলা মেলেনি" for the call.

## One-time setup (do all steps together)

### 1. GitHub
- Put this `landing-page/` folder at the root of `potentialit/client`
  (alongside existing files — do not modify/delete anything else), commit, push.

### 2. Cloudflare D1 database
- Cloudflare dashboard (Sobarbazar01 account) → Workers & Pages → D1 → Create
  database → name: `sobarbazar-gur`. Copy its **database_id**.
- Run the schema (dashboard → D1 → sobarbazar-gur → Console, paste
  `landing-page/schema.sql` and execute), or locally:
  `npx wrangler d1 execute sobarbazar-gur --remote --file=landing-page/schema.sql`
- Paste the database_id into `landing-page/wrangler.toml` (`REPLACE_ME`), commit, push.

### 3. Cloudflare Pages project (Connect to Git)
- Workers & Pages → Create → Pages → Connect to Git → select
  `potentialit/client`.
- **Root directory: `landing-page`**
- Framework preset: None. **Build command: (empty / none).**
- **Build output directory: `public`**
- Deploy. Every later push to the production branch auto-deploys.

### 4. Bind D1 + set env vars
Pages project `sobarbazar-gur` → Settings:
- **Bindings** → Add → D1 database → Variable name: `DB` → database:
  `sobarbazar-gur`. (If wrangler.toml is picked up, this is already declared;
  verify it shows.)
- **Variables and secrets** (Production) — add all of these together:

  | Name | Type | Value |
  |---|---|---|
  | `META_PIXEL_ID` | Secret | SobarBazar Pixel/Dataset ID (from owner) |
  | `META_CAPI_TOKEN` | Secret | Conversions API access token (from owner) |
  | `META_API_VERSION` | Secret | optional, default `v26.0` (Meta removes v21.0 on 21 Jan 2027) |
  | `META_TEST_EVENT_CODE` | Secret | optional, only while testing — **remove before going live** |
  | `ADMIN_PASSWORD` | Secret | password for `/admin` login with SobarBazar email (owner sets; `ADMIN_EMAIL` = SobarBazar mail) |
  | `SESSION_SECRET` | Secret | any long random string |
  | `ORDER_WEBHOOK_URL` | Secret | WhatsApp order alert: set WhatsApp Cloud API vars below, or webhook relay; admin also has wa.me buttons |

  Add every value as type **Secret**. This project has a `wrangler.toml`, so Cloudflare takes
  plain Text variables from that file only and does not let you edit them in the dashboard.
- After adding bindings/vars: Deployments → Retry deployment (or push a commit).

### 5. Custom domain
- Pages project → Custom domains → Set up → `gur.sobarbazar.com.bd`.
  This replaces the current direct-upload deployment on that hostname.
  Do not touch apex/www DNS.
- Verify the domain in Meta Business settings (Brand safety → Domains).

### 6. Still needed from the business owner
- SobarBazar **Pixel ID + CAPI access token** (not the Acne Safe ones).
- Confirm delivery rule/time (3kg free + pithar chal, otherwise ৳120) and
  refund terms for the page/FAQ.
- Order alert = WhatsApp (owner confirmed 2026-12-29). Server auto-send needs WhatsApp Cloud API token + phone-number-id (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_ALERT_TO=8801411466610`); until then /admin shows new orders + wa.me click-to-chat. Delivery time confirmed: Dhaka 1-2 days, outside 1-3 days (on page). Admin login email = SobarBazar mail. Pixel/CAPI: owner will give later — code reads env, page works without it.
  or check `/admin` manually.
- Real customer reviews before any star ratings go back on the page.

## Acceptance checklist
- [ ] Test order appears in `/admin` as **New** with correct items and total
- [ ] Events Manager shows **PlaceOrder** from Browser and Server, deduplicated
- [ ] **No Purchase** appears after placing an order
- [ ] Turning Confirm ON shows one **Server Purchase** within seconds, value + BDT
- [ ] Double click / refresh / toggling again sends no second Purchase
- [ ] A failed send shows **Failed** with a working Retry button
- [ ] Order still saves when the CAPI token is wrong
- [ ] Price change in `/admin` updates page, total, saved order
- [ ] `META_TEST_EVENT_CODE` removed before going live
- [ ] Tested on Android, iPhone, and the Facebook in-app browser

## Notes
- Prices are calculated on the server (`functions/_lib/catalog.js`). An order whose
  total differs from what the buyer saw is refused and the page shows the new price.
- AddToCart fires on every add and carries all selected products (ids, quantities,
  value without delivery). PlaceOrder and Purchase use the full order total.
- Phase 1 admin is single-password (no roles yet); `confirmed_by` is logged
  as `admin` with timestamp. Benefits/FAQ text is
  still edited in `public/index.html`.
- Fake orders (`functions/_lib/guard.js`): honeypot, signed page-load token (3 s to 24 h),
  fake number patterns, links in name/address, one order per hour per phone and per IP
  (IP limit and a block list are in `/admin`); over the limit the buyer is sent to WhatsApp.
  Repeat phone within 24h is flagged in admin.
