-- One category per name within a section, ignoring case and surrounding
-- spaces ("Frozen" and "frozen " clash; Groceries "Snacks" and Menu "Snacks"
-- don't). admin-menu.ts checks this first with a friendly message; the index
-- is the backstop. If this fails on an existing database, rename or merge
-- the duplicate categories first:
--   SELECT section, lower(trim(name)), count(*) FROM categories GROUP BY 1, 2 HAVING count(*) > 1;
CREATE UNIQUE INDEX categories_section_name ON categories (section, lower(trim(name)));
