-- Grocery stock: where an item sits in the shop, how many are on hand and
-- when each delivery expires.
--
-- Stock is held in batches (one per delivery), each with its own expiry date,
-- so a restock with a later date doesn't hide an older batch that is about
-- to expire. An item's quantity is the sum of its batches; its "expires on"
-- date is the earliest batch that still has stock.

ALTER TABLE menu_items ADD COLUMN aisle TEXT;
ALTER TABLE menu_items ADD COLUMN rack TEXT;
-- Low-stock warning level for this item; NULL = the default in settings.stock.
ALTER TABLE menu_items ADD COLUMN low_stock_at REAL;
-- 1 = imported from the stock list and still waiting for its aisle walk
-- (quantity, expiry, aisle/rack, photo). Hidden from the shop until done.
ALTER TABLE menu_items ADD COLUMN needs_setup INTEGER NOT NULL DEFAULT 0;

CREATE TABLE stock_batches (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  qty REAL NOT NULL,              -- remaining
  qty_received REAL NOT NULL,
  expiry_date TEXT NOT NULL,      -- YYYY-MM-DD
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  note TEXT
);
CREATE INDEX stock_batches_item ON stock_batches (item_id);
CREATE INDEX stock_batches_expiry ON stock_batches (expiry_date);

-- Every change to a batch, for the Insights page and to see what happened.
--   reason: received | order | adjust | expired
CREATE TABLE stock_moves (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  batch_id TEXT,
  delta REAL NOT NULL,
  reason TEXT NOT NULL,
  order_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX stock_moves_item ON stock_moves (item_id, created_at);
CREATE INDEX stock_moves_created ON stock_moves (created_at);

-- Daily expiry alerts (WhatsApp/email) and their outcome.
CREATE TABLE alert_logs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,             -- expiry
  channel TEXT NOT NULL,          -- whatsapp | email
  status TEXT NOT NULL,           -- sent | failed | skipped
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO settings (key, value_json) VALUES
  ('stock', '{"urgentDays":7,"soonDays":30,"lowStockDefault":3,"alertHour":8}');
