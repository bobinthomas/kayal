-- Christmas Specials 2026: pickup bookings, one package per booking.
CREATE TABLE bookings (
  id                TEXT PRIMARY KEY,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  menu_option       TEXT NOT NULL CHECK (menu_option IN ('option1','option2')),
  event_date        TEXT NOT NULL,              -- 'YYYY-MM-DD'
  time_slot         TEXT NOT NULL,              -- pickup slot start, 'HH:MM'
  package_size      INTEGER NOT NULL CHECK (package_size IN (2,4,10)),
  selections        TEXT NOT NULL,              -- JSON {courseId: choiceId}
  payment_method    TEXT NOT NULL CHECK (payment_method IN ('whatsapp_cash','card')),
  price_total       INTEGER NOT NULL,           -- cents, recomputed server-side
  customer_name     TEXT NOT NULL,
  customer_phone    TEXT NOT NULL,
  customer_email    TEXT,
  notes             TEXT,
  receipt_key       TEXT,
  payment_reference TEXT,
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','declined'))
);

CREATE INDEX idx_bookings_event_date ON bookings (event_date);
CREATE INDEX idx_bookings_status ON bookings (status);

CREATE TABLE analytics_events (
  id         TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  session_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  step       TEXT,
  detail     TEXT
);

CREATE INDEX idx_analytics_session ON analytics_events (session_id);
CREATE INDEX idx_analytics_event_name ON analytics_events (event_name);
CREATE INDEX idx_analytics_created_at ON analytics_events (created_at);

-- Admin-closed dates/slots. Empty time_slot closes the whole date for that
-- menu option; a non-empty one closes just that pickup slot.
CREATE TABLE availability_blocks (
  id          TEXT PRIMARY KEY,
  created_at  TEXT NOT NULL,
  menu_option TEXT NOT NULL CHECK (menu_option IN ('option1','option2')),
  event_date  TEXT NOT NULL,
  time_slot   TEXT NOT NULL DEFAULT ''
);

CREATE UNIQUE INDEX idx_availability_blocks_unique
  ON availability_blocks (menu_option, event_date, time_slot);
