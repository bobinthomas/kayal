-- Storefront sections: Restaurant Menu, Groceries and (weekend) Specials.
-- A category belongs to one section; its items follow it.
ALTER TABLE categories ADD COLUMN section TEXT NOT NULL DEFAULT 'menu';

-- Admin-created items have always lived in 'custom' and been sold as groceries.
UPDATE categories SET section = 'grocery' WHERE id = 'custom';
UPDATE categories SET name = 'General groceries' WHERE id = 'custom' AND name = 'Custom';

-- Groceries: stock code (used by the spreadsheet import), pack size, and
-- whether the final price is set after weighing.
ALTER TABLE menu_items ADD COLUMN sku TEXT;
-- SKUs are matched ignoring case ("rice-5" = "RICE-5").
CREATE UNIQUE INDEX menu_items_sku ON menu_items (lower(sku)) WHERE sku IS NOT NULL;
ALTER TABLE menu_items ADD COLUMN unit TEXT;
ALTER TABLE menu_items ADD COLUMN weight_adjusted INTEGER NOT NULL DEFAULT 0;

-- Specials: pickup only, days it is served ("sat,sun"; NULL = any day) and
-- the last time to order for that week ("fri 18:00"; NULL = no cut-off).
ALTER TABLE menu_items ADD COLUMN pickup_only INTEGER NOT NULL DEFAULT 0;
ALTER TABLE menu_items ADD COLUMN available_days TEXT;
ALTER TABLE menu_items ADD COLUMN cutoff TEXT;

-- The day the customer wants the order (asked when it has specials).
ALTER TABLE orders ADD COLUMN for_date TEXT;
