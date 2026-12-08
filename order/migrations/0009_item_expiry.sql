-- Groceries: the item's own expiry date, required in the add/edit form.
-- Items with counted stock keep one expiry per batch (stock_batches); this
-- date drives the expiry badges, Insights and the daily alert for items
-- without counted stock.
ALTER TABLE menu_items ADD COLUMN expiry_date TEXT;
CREATE INDEX IF NOT EXISTS idx_menu_items_expiry ON menu_items(expiry_date);
