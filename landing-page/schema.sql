-- SobarBazar gur landing — D1 schema. Run once:
--   npx wrangler d1 execute sobarbazar-gur --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  items_json TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  delivery_charge INTEGER NOT NULL,
  total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'New', -- New, Confirmed, Shipped, Delivered, Returned, Cancelled
  note TEXT DEFAULT '',
  utm_source TEXT DEFAULT '', utm_medium TEXT DEFAULT '', utm_campaign TEXT DEFAULT '',
  utm_content TEXT DEFAULT '', utm_term TEXT DEFAULT '',
  fbclid TEXT DEFAULT '', fbp TEXT DEFAULT '', fbc TEXT DEFAULT '',
  ip TEXT DEFAULT '', user_agent TEXT DEFAULT '', page_url TEXT DEFAULT '',
  place_order_event_id TEXT DEFAULT '', place_order_capi_response TEXT DEFAULT '',
  purchase_event_id TEXT DEFAULT '', purchase_status TEXT, -- NULL | Sending | Sent | Failed
  purchase_sent_at TEXT, purchase_capi_response TEXT DEFAULT '',
  confirmed_by TEXT, confirmed_at TEXT,
  repeat_24h INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

CREATE TABLE IF NOT EXISTS rate_limits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  created_at TEXT NOT NULL
);
-- Products, prices, delivery charges and videos edited in /admin (also created by the first save).
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_ip_time ON rate_limits(ip, created_at);
