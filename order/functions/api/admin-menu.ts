/**
 * Admin: menu, groceries and specials.
 *   GET  -> every item (listed or not) + categories (with their section)
 *   POST -> { action, ... }
 *     Items:      "list" | "unlist" | "availability" | "popular" | "image" | "create" | "update" | "delete"
 *     Categories: "category-create" | "category-update"
 *     Groceries:  "import" { rows, format, dryRun } — spreadsheet rows matched on SKU
 *     Stock:      "stock-add" { id, stock: { qty, expiryDate, note? } } — a new batch (delivery)
 *                 "stock-set" { batchId, qty, reason: "adjust" | "expired" } — count or remove a batch
 * Grocery items need a first batch (quantity + expiry date) when created.
 * "list"/"unlist" control storefront visibility; "availability" is the
 * in-stock toggle; "create" adds an admin item (id "custom-…", listed
 * immediately); "delete" only removes admin items — catalog dishes synced
 * from the main site are unlisted instead.
 */
import { checkAdminAuth, type AdminEnv } from "./_auth";
import { addBatchStatements, cleanQty, stockSettings, validDate } from "./_stock";
import { json, SECTIONS, type Section } from "./_util";

interface Env extends AdminEnv {
  DB: D1Database;
}

type ItemFields = {
  categoryId?: string;
  name?: string;
  description?: string;
  priceCents?: number;
  tags?: string[];
  imageUrl?: string;
  sku?: string;
  unit?: string;
  weightAdjusted?: boolean;
  pickupOnly?: boolean;
  availableDays?: string[];
  cutoff?: string;
  aisle?: string;
  rack?: string;
  /** Low-stock level; null = the default in Settings. */
  lowStockAt?: number | null;
  /** Groceries: the item's expiry date (YYYY-MM-DD), required in the form. */
  expiryDate?: string | null;
};

/** A delivery: quantity and its expiry date (YYYY-MM-DD). */
type StockIn = { qty?: number; expiryDate?: string; note?: string };

interface Body extends ItemFields {
  action?: string;
  id?: string;
  available?: boolean;
  popular?: boolean;
  blurb?: string;
  section?: string;
  /** Create/update: save even when an item with the same name and pack size exists. */
  allowDuplicate?: boolean;
  rows?: ImportRow[];
  /** "pos" = POS stock export (price/stock only for known SKUs); default template. */
  format?: string;
  dryRun?: boolean;
  stock?: StockIn;
  batchId?: string;
  qty?: number;
  reason?: string;
}

/** One spreadsheet row (all text, as read from the CSV). */
type ImportRow = Record<string, string | undefined>;

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const MAX_IMPORT_ROWS = 1000;
const SECTION_NAME: Record<Section, string> = { menu: "the restaurant menu", grocery: "Groceries", specials: "Weekend specials" };

// Site-relative path ("/images/...") or an https URL; anything else (e.g.
// "javascript:") is refused. Empty string clears the image.
function cleanImageUrl(v: unknown): string | null | false {
  const s = typeof v === "string" ? v.trim().slice(0, 500) : "";
  if (!s) return null;
  return /^(\/[^/]|https:\/\/)/.test(s) ? s : false;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
/** Names: trimmed, inner runs of spaces collapsed ("Frozen  Foods" = "Frozen Foods"). */
const cleanName = (v: unknown, max: number) => text(v, max).replace(/\s+/g, " ");

/** A category of this section already using the name (case-insensitive), other than `exceptId`. */
async function categoryNameTaken(db: D1Database, section: Section, name: string, exceptId = "") {
  return db
    .prepare(`SELECT id, name FROM categories WHERE section = ? AND lower(trim(name)) = lower(?) AND id != ?`)
    .bind(section, name, exceptId)
    .first<{ id: string; name: string }>();
}

/**
 * An item in the same section with the same name and pack size (case-insensitive),
 * other than `exceptId`. Same name with a different pack size is a different product.
 */
async function itemDuplicate(db: D1Database, categoryId: string, name: string, unit: string | null, exceptId = "") {
  return db
    .prepare(
      `SELECT m.id, m.name, m.unit, c.name AS category
       FROM menu_items m JOIN categories c ON c.id = m.category_id
       WHERE c.section = (SELECT section FROM categories WHERE id = ?)
         AND lower(trim(m.name)) = lower(?) AND lower(COALESCE(trim(m.unit), '')) = lower(?) AND m.id != ?`,
    )
    .bind(categoryId, name, unit ?? "", exceptId)
    .first<{ id: string; name: string; unit: string | null; category: string }>();
}

const duplicateResponse = (d: { name: string; unit: string | null; category: string }) =>
  json(
    {
      ok: false,
      duplicate: d,
      error: `"${d.name}${d.unit ? ` (${d.unit})` : ""}" is already in ${d.category}.`,
    },
    409,
  );
const validPrice = (c: unknown): c is number => typeof c === "number" && Number.isFinite(c) && c >= 0 && c <= 500000;

/** ["sat","sun"] -> "sat,sun" in week order; empty -> null (any day); false if invalid. */
function cleanDays(v: unknown): string | null | false {
  if (!Array.isArray(v) || v.length === 0) return null;
  const days = v.map((d) => String(d).toLowerCase().slice(0, 3));
  if (days.some((d) => !(DAYS as readonly string[]).includes(d))) return false;
  return DAYS.filter((d) => days.includes(d)).join(",");
}

/** "fri 18:00" (day + 24h time, Sydney time); empty -> null; false if invalid. */
function cleanCutoff(v: unknown): string | null | false {
  const s = text(v, 20).toLowerCase();
  if (!s) return null;
  const m = /^(mon|tue|wed|thu|fri|sat|sun)\w*\s+([01]?\d|2[0-3]):([0-5]\d)$/.exec(s);
  return m ? `${m[1]} ${m[2].padStart(2, "0")}:${m[3]}` : false;
}

/** A valid delivery, or an error message. */
function cleanStockIn(s: StockIn | undefined): { qty: number; expiryDate: string; note: string | null } | string {
  if (!s) return "Enter the quantity and expiry date.";
  const qty = cleanQty(s.qty);
  if (qty === null || qty <= 0) return "Enter how many are on the shelf.";
  if (!validDate(s.expiryDate)) return "Enter the expiry date.";
  return { qty, expiryDate: s.expiryDate, note: text(s.note, 120) || null };
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

/**
 * Validated column values for the given (present) fields — create sends them
 * all, update only what the admin changed. Returns an error message instead
 * when a value is invalid.
 */
async function itemColumns(db: D1Database, b: ItemFields, creating: boolean): Promise<Record<string, unknown> | string> {
  const cols: Record<string, unknown> = {};
  if (creating || b.name !== undefined) {
    const name = cleanName(b.name, 120);
    if (!name) return "Name is required.";
    cols.name = name;
  }
  if (creating || b.priceCents !== undefined) {
    const price = typeof b.priceCents === "number" ? Math.round(b.priceCents) : NaN;
    if (!validPrice(price)) return "Enter a valid price.";
    cols.price_cents = price;
  }
  if (creating || b.categoryId !== undefined) {
    const cat = await db.prepare(`SELECT id FROM categories WHERE id = ?`).bind(b.categoryId ?? "").first();
    if (!cat) return "Choose a category.";
    cols.category_id = b.categoryId;
  }
  if (b.description !== undefined) cols.description = text(b.description, 400) || null;
  if (b.imageUrl !== undefined) {
    const image = cleanImageUrl(b.imageUrl);
    if (image === false) return "Image must be an https:// link or a /images/… path.";
    cols.image_url = image;
  }
  if (b.tags !== undefined) {
    cols.tags_json = JSON.stringify((Array.isArray(b.tags) ? b.tags : []).filter((t) => typeof t === "string").slice(0, 6));
  }
  if (b.sku !== undefined) cols.sku = text(b.sku, 60) || null;
  if (b.unit !== undefined) cols.unit = text(b.unit, 40) || null;
  if (b.weightAdjusted !== undefined) cols.weight_adjusted = b.weightAdjusted ? 1 : 0;
  if (b.pickupOnly !== undefined) cols.pickup_only = b.pickupOnly ? 1 : 0;
  if (b.availableDays !== undefined) {
    const days = cleanDays(b.availableDays);
    if (days === false) return "Pick valid days.";
    cols.available_days = days;
  }
  if (b.cutoff !== undefined) {
    const cutoff = cleanCutoff(b.cutoff);
    if (cutoff === false) return 'Cut-off must look like "fri 18:00".';
    cols.cutoff = cutoff;
  }
  if (b.expiryDate !== undefined) {
    if (!b.expiryDate) cols.expiry_date = null;
    else if (!validDate(b.expiryDate)) return "Enter a valid expiry date.";
    else cols.expiry_date = b.expiryDate;
  }
  if (b.aisle !== undefined) cols.aisle = text(b.aisle, 20) || null;
  if (b.rack !== undefined) cols.rack = text(b.rack, 20) || null;
  if (b.lowStockAt !== undefined) {
    if (b.lowStockAt === null) cols.low_stock_at = null;
    else {
      const n = cleanQty(b.lowStockAt);
      if (n === null) return "Low-stock level must be a number.";
      cols.low_stock_at = n;
    }
  }
  if (typeof cols.sku === "string") {
    const clash = await db.prepare(`SELECT name FROM menu_items WHERE lower(sku) = lower(?)`).bind(cols.sku).first<{ name: string }>();
    if (clash) return `SKU "${cols.sku}" is already used by "${clash.name}".`;
  }
  return cols;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!(await checkAdminAuth(request, env))) return json({ ok: false, error: "Unauthorized" }, 401);
  const [categories, items] = await Promise.all([
    env.DB.prepare(`SELECT id, name, blurb, section, sort FROM categories ORDER BY sort, name`).all(),
    env.DB.prepare(
      `SELECT m.id, m.category_id, c.section, m.name, m.description, m.price_cents, m.tags_json, m.image_url,
              m.available, m.listed, m.sku, m.unit, m.weight_adjusted, m.pickup_only, m.available_days, m.cutoff,
              m.aisle, m.rack, m.low_stock_at, m.needs_setup, m.expiry_date,
              EXISTS (SELECT 1 FROM stock_batches b WHERE b.item_id = m.id) AS tracked
       FROM menu_items m JOIN categories c ON c.id = m.category_id ORDER BY m.sort`,
    ).all<{ id: string; tags_json: string }>(),
  ]);
  // Batches still holding stock, earliest expiry first (groceries only have them).
  const batches = await env.DB.prepare(
    `SELECT id, item_id, qty, qty_received, expiry_date, received_at, note FROM stock_batches WHERE qty > 0 ORDER BY expiry_date, received_at`,
  ).all<{ item_id: string }>();
  const byItem = new Map<string, unknown[]>();
  for (const { item_id, ...b } of batches.results) byItem.set(item_id, [...(byItem.get(item_id) ?? []), b]);
  return json({
    ok: true,
    categories: categories.results,
    items: items.results.map(({ tags_json, ...i }) => ({ ...i, tags: JSON.parse(tags_json) as string[], batches: byItem.get(i.id) ?? [] })),
    stockSettings: await stockSettings(env.DB),
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!(await checkAdminAuth(request, env))) return json({ ok: false, error: "Unauthorized" }, 401);
  const b = (await request.json().catch(() => ({}))) as Body;
  const db = env.DB;

  if (b.action === "create") {
    // Excluding sku when blank keeps the uniqueness check meaningful.
    const cols = await itemColumns(db, { ...b, sku: b.sku || undefined }, true);
    if (typeof cols === "string") return json({ ok: false, error: cols }, 400);
    // Groceries need an expiry date; counted stock is optional and uses that
    // date unless the delivery has its own.
    const section = await db.prepare(`SELECT section FROM categories WHERE id = ?`).bind(cols.category_id).first<{ section: Section }>();
    const grocery = section?.section === "grocery";
    if (grocery && !cols.expiry_date) return json({ ok: false, error: "Enter the expiry date (it's on the pack)." }, 400);
    const stock = grocery && b.stock ? cleanStockIn({ ...b.stock, expiryDate: b.stock.expiryDate ?? (cols.expiry_date as string) }) : null;
    if (typeof stock === "string") return json({ ok: false, error: stock }, 400);
    if (!b.allowDuplicate) {
      const dup = await itemDuplicate(db, cols.category_id as string, cols.name as string, (cols.unit as string | null | undefined) ?? null);
      if (dup) return duplicateResponse(dup);
    }
    const id = `custom-${crypto.randomUUID().slice(0, 8)}`;
    const names = Object.keys(cols);
    await db.batch([
      db
        .prepare(
          `INSERT INTO menu_items (id, ${names.join(", ")}, available, listed, sort)
           VALUES (?, ${names.map(() => "?").join(", ")}, 1, 1, (SELECT COALESCE(MAX(sort), 0) + 1 FROM menu_items))`,
        )
        .bind(id, ...names.map((n) => cols[n])),
      ...(stock ? addBatchStatements(db, id, stock.qty, stock.expiryDate, stock.note) : []),
    ]);
    return json({ ok: true, id });
  }

  if (b.action === "category-create" || b.action === "category-update") {
    const name = cleanName(b.name, 80);
    const section = (b.section ?? "menu") as Section;
    if (!name) return json({ ok: false, error: "Category name is required." }, 400);
    if (!SECTIONS.includes(section)) return json({ ok: false, error: "Unknown section." }, 400);
    // One category per name in a section ("Frozen" and "frozen " are the same).
    const taken = await categoryNameTaken(db, section, name, b.action === "category-update" ? (b.id ?? "") : "");
    if (taken) {
      return json({ ok: false, existingId: taken.id, error: `There is already a category called "${taken.name}" in ${SECTION_NAME[section]}.` }, 409);
    }
    const blurb = text(b.blurb, 200) || null;
    if (b.action === "category-create") {
      const id = `${slug(name) || "category"}-${crypto.randomUUID().slice(0, 4)}`;
      await db
        .prepare(
          `INSERT INTO categories (id, name, blurb, section, sort) VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(sort), 0) + 1 FROM categories))`,
        )
        .bind(id, name, blurb, section)
        .run();
      return json({ ok: true, id });
    }
    const r = await db
      .prepare(`UPDATE categories SET name = ?, blurb = ?, section = ? WHERE id = ?`)
      .bind(name, blurb, section, b.id ?? "")
      .run();
    if (!r.meta.changes) return json({ ok: false, error: "Category not found." }, 404);
    return json({ ok: true });
  }

  if (b.action === "stock-set") {
    const qty = cleanQty(b.qty);
    if (qty === null) return json({ ok: false, error: "Enter a quantity (0 or more)." }, 400);
    const batch = await db.prepare(`SELECT id, item_id, qty FROM stock_batches WHERE id = ?`).bind(b.batchId ?? "").first<{ id: string; item_id: string; qty: number }>();
    if (!batch) return json({ ok: false, error: "Stock batch not found." }, 404);
    const delta = Math.round((qty - batch.qty) * 1000) / 1000;
    if (delta === 0) return json({ ok: true });
    await db.batch([
      db.prepare(`UPDATE stock_batches SET qty = ? WHERE id = ?`).bind(qty, batch.id),
      db
        .prepare(`INSERT INTO stock_moves (id, item_id, batch_id, delta, reason) VALUES (?, ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), batch.item_id, batch.id, delta, b.reason === "expired" ? "expired" : "adjust"),
      db
        .prepare(
          `UPDATE menu_items SET available = CASE WHEN COALESCE((SELECT SUM(qty) FROM stock_batches WHERE item_id = ?), 0) > 0 THEN 1 ELSE 0 END WHERE id = ?`,
        )
        .bind(batch.item_id, batch.item_id),
    ]);
    return json({ ok: true });
  }

  if (b.action === "import") return importGroceries(db, b.rows, b.format === "pos" ? "pos" : "template", b.dryRun !== false);

  if (!b.id) return json({ ok: false, error: "Missing item id." }, 400);
  const exists = await db
    .prepare(
      `SELECT m.id, m.sku, m.price_cents, m.listed, m.name, m.unit, m.category_id, m.aisle, m.rack, m.needs_setup, m.expiry_date
       FROM menu_items m WHERE m.id = ?`,
    )
    .bind(b.id)
    .first<{
      expiry_date: string | null;
      id: string;
      sku: string | null;
      price_cents: number;
      listed: number;
      name: string;
      unit: string | null;
      category_id: string;
      aisle: string | null;
      rack: string | null;
      needs_setup: number;
    }>();
  if (!exists) return json({ ok: false, error: "Item not found." }, 404);

  switch (b.action) {
    case "list":
    case "unlist":
      await db
        .prepare(`UPDATE menu_items SET listed = ? WHERE id = ?`)
        .bind(b.action === "list" ? 1 : 0, b.id)
        .run();
      return json({ ok: true });
    case "image": {
      // Photo-only change (upload, replace or remove) without resending the rest.
      const image = cleanImageUrl(b.imageUrl);
      if (image === false) return json({ ok: false, error: "Image must be an https:// link or a /images/… path." }, 400);
      await db.prepare(`UPDATE menu_items SET image_url = ? WHERE id = ?`).bind(image, b.id).run();
      return json({ ok: true });
    }
    case "availability":
      await db
        .prepare(`UPDATE menu_items SET available = ? WHERE id = ?`)
        .bind(b.available ? 1 : 0, b.id)
        .run();
      return json({ ok: true });
    case "popular": {
      const row = await db.prepare(`SELECT tags_json FROM menu_items WHERE id = ?`).bind(b.id).first<{ tags_json: string }>();
      const rest = (JSON.parse(row?.tags_json ?? "[]") as string[]).filter((t) => t !== "popular");
      const tags = b.popular ? [...rest, "popular"] : rest;
      await db.prepare(`UPDATE menu_items SET tags_json = ? WHERE id = ?`).bind(JSON.stringify(tags), b.id).run();
      return json({ ok: true });
    }
    case "update": {
      // Re-saving the item's own SKU isn't a clash.
      const sku = b.sku !== undefined && text(b.sku, 60).toLowerCase() === (exists.sku ?? "").toLowerCase() ? undefined : b.sku;
      const cols = await itemColumns(db, { ...b, sku }, false);
      if (typeof cols === "string") return json({ ok: false, error: cols }, 400);
      if (!b.allowDuplicate && (cols.name !== undefined || cols.unit !== undefined || cols.category_id !== undefined)) {
        const dup = await itemDuplicate(
          db,
          (cols.category_id as string | undefined) ?? exists.category_id,
          (cols.name as string | undefined) ?? exists.name,
          cols.unit !== undefined ? (cols.unit as string | null) : exists.unit,
          b.id,
        );
        if (dup) return duplicateResponse(dup);
      }
      // Imported without a price, it waited hidden; giving it one shows it.
      if (typeof cols.price_cents === "number" && cols.price_cents > 0 && exists.price_cents === 0 && !exists.listed) cols.listed = 1;
      const expiry = cols.expiry_date !== undefined ? (cols.expiry_date as string | null) : exists.expiry_date;
      // A form save (it always sends the name) of a grocery needs an expiry date.
      if (b.name !== undefined) {
        const cat = (cols.category_id as string | undefined) ?? exists.category_id;
        const section = await db.prepare(`SELECT section FROM categories WHERE id = ?`).bind(cat).first<{ section: Section }>();
        if (section?.section === "grocery" && !expiry) return json({ ok: false, error: "Enter the expiry date (it's on the pack)." }, 400);
      }
      // Optional counted stock comes with the save, dated by the item's expiry
      // unless the delivery has its own.
      const stock = b.stock ? cleanStockIn({ ...b.stock, expiryDate: b.stock.expiryDate ?? expiry ?? undefined }) : null;
      if (typeof stock === "string") return json({ ok: false, error: stock }, 400);
      if (exists.needs_setup) {
        // Checked and saved with a price and an expiry date = set up, so it
        // goes on sale. Stock and shelf are optional for now.
        const price = (cols.price_cents as number | undefined) ?? exists.price_cents;
        if (price > 0 && expiry) {
          cols.needs_setup = 0;
          cols.listed = 1;
        }
      }
      const names = Object.keys(cols);
      const stmts: D1PreparedStatement[] = [];
      if (names.length) {
        stmts.push(db.prepare(`UPDATE menu_items SET ${names.map((n) => `${n} = ?`).join(", ")} WHERE id = ?`).bind(...names.map((n) => cols[n]), b.id));
      }
      if (stock) stmts.push(...addBatchStatements(db, b.id, stock.qty, stock.expiryDate, stock.note));
      if (stmts.length) await db.batch(stmts);
      return json({ ok: true, setupDone: cols.needs_setup === 0 });
    }
    case "stock-add": {
      const stock = cleanStockIn(b.stock);
      if (typeof stock === "string") return json({ ok: false, error: stock }, 400);
      await db.batch(addBatchStatements(db, b.id, stock.qty, stock.expiryDate, stock.note));
      return json({ ok: true });
    }
    case "delete":
      if (!b.id.startsWith("custom-")) {
        return json({ ok: false, error: "Only items added here can be deleted; remove catalog dishes instead." }, 400);
      }
      await db.batch([
        db.prepare(`DELETE FROM stock_batches WHERE item_id = ?`).bind(b.id),
        db.prepare(`DELETE FROM menu_items WHERE id = ?`).bind(b.id),
      ]);
      return json({ ok: true });
    default:
      return json({ ok: false, error: "Unknown action." }, 400);
  }
};

const yes = (v: string | undefined, fallback: boolean) => {
  const s = (v ?? "").trim().toLowerCase();
  if (!s) return fallback;
  return ["yes", "y", "true", "1"].includes(s);
};

/**
 * Grocery spreadsheet import, matched on SKU. Unknown category names become
 * new grocery categories. With dryRun (the default) nothing is written — the
 * admin sees the summary and any row errors first; a real run is one batch
 * (all rows or none).
 *
 * "template" (dashboard CSV): a known SKU is fully updated from the file.
 * "pos" (POS stock export): a known SKU only gets its price and stock —
 * name, pack size, category, photo and shown/hidden stay as set online. New
 * items come in hidden until they have a price; stock 0 or less = sold out.
 */
async function importGroceries(db: D1Database, rows: ImportRow[] | undefined, format: "pos" | "template", dryRun: boolean) {
  if (!Array.isArray(rows) || rows.length === 0) return json({ ok: false, error: "The file has no rows." }, 400);
  if (rows.length > MAX_IMPORT_ROWS) return json({ ok: false, error: `Import at most ${MAX_IMPORT_ROWS} rows at a time.` }, 400);
  const pos = format === "pos";

  const [cats, existing] = await Promise.all([
    db.prepare(`SELECT id, name, section FROM categories`).all<{ id: string; name: string; section: Section }>(),
    db.prepare(`SELECT id, sku FROM menu_items WHERE sku IS NOT NULL`).all<{ id: string; sku: string }>(),
  ]);
  // Keyed like cleanName + lower case, so "Frozen  foods " finds "Frozen Foods".
  const groceryCats = new Map(cats.results.filter((c) => c.section === "grocery").map((c) => [cleanName(c.name, 80).toLowerCase(), c.id]));
  const idBySku = new Map(existing.results.map((r) => [r.sku.toLowerCase(), r.id]));

  const errors: { row: number; error: string }[] = [];
  const newCats = new Map<string, { id: string; name: string }>();
  const seen = new Set<string>();
  const stmts: D1PreparedStatement[] = [];
  let created = 0;
  let updated = 0;
  let hiddenNoPrice = 0;
  let soldOut = 0;

  const categoryId = (name: string) => {
    let id = groceryCats.get(name.toLowerCase()) ?? newCats.get(name.toLowerCase())?.id;
    if (!id) {
      id = `${slug(name) || "groceries"}-${crypto.randomUUID().slice(0, 4)}`;
      newCats.set(name.toLowerCase(), { id, name });
    }
    return id;
  };
  const insert = (values: Record<string, unknown>, sku: string) => {
    const cols = Object.keys(values);
    stmts.push(
      db
        .prepare(
          `INSERT INTO menu_items (id, sku, ${cols.join(", ")}, tags_json, sort)
           VALUES (?, ?, ${cols.map(() => "?").join(", ")}, '[]', (SELECT COALESCE(MAX(sort), 0) + 1 FROM menu_items))`,
        )
        .bind(`custom-${crypto.randomUUID().slice(0, 8)}`, sku, ...cols.map((c) => values[c])),
    );
  };

  rows.forEach((r, i) => {
    const line = i + 2; // spreadsheet row number (row 1 is the header)
    const sku = text(r.sku, 60);
    const name = cleanName(r.name, 120);
    const category = cleanName(r.category, 80);
    const priceText = String(r.price ?? "").replace(/[$,\s]/g, "");
    const price = priceText ? Math.round(parseFloat(priceText) * 100) : null;
    if (!sku) return errors.push({ row: line, error: "Missing SKU." });
    if (seen.has(sku.toLowerCase())) return errors.push({ row: line, error: `SKU "${sku}" appears twice in the file.` });
    seen.add(sku.toLowerCase());
    if (!name) return errors.push({ row: line, error: "Missing name." });
    if (!category) return errors.push({ row: line, error: "Missing category." });
    if (price !== null && !validPrice(price)) return errors.push({ row: line, error: "Price must be a number, e.g. 4.99." });
    if (price === null && !pos) return errors.push({ row: line, error: "Missing price." });
    const id = idBySku.get(sku.toLowerCase());

    if (pos) {
      const stock = parseFloat(String(r.stock ?? ""));
      const available = Number.isFinite(stock) ? (stock > 0 ? 1 : 0) : null;
      if (available === 0) soldOut++;
      if (id) {
        updated++;
        // Price and stock only. An item that was waiting for a price shows
        // once the POS has one.
        const sets: string[] = [];
        const binds: unknown[] = [];
        if (price !== null) {
          sets.push(`listed = CASE WHEN price_cents = 0 AND listed = 0 AND ? > 0 THEN 1 ELSE listed END`, `price_cents = ?`);
          binds.push(price, price);
        }
        if (available !== null) {
          sets.push(`available = ?`);
          binds.push(available);
        }
        if (sets.length) stmts.push(db.prepare(`UPDATE menu_items SET ${sets.join(", ")} WHERE id = ?`).bind(...binds, id));
      } else {
        created++;
        if (!price) hiddenNoPrice++;
        insert(
          {
            category_id: categoryId(category),
            name,
            price_cents: price ?? 0,
            unit: text(r.unit, 40) || null,
            available: available ?? 1,
            listed: price ? 1 : 0,
          },
          sku,
        );
      }
      return;
    }

    const image = cleanImageUrl(r.image_url);
    if (image === false) return errors.push({ row: line, error: "Image must be an https:// link or a /images/… path." });
    const values = {
      category_id: categoryId(category),
      name,
      description: text(r.description, 400) || null,
      price_cents: price as number,
      unit: text(r.unit, 40) || null,
      weight_adjusted: yes(r.weight_adjusted, false) ? 1 : 0,
      image_url: image,
      available: yes(r.available, true) ? 1 : 0,
      listed: yes(r.shown, true) ? 1 : 0,
    } as Record<string, unknown>;
    // Only columns the file has: re-importing an older export keeps shelf locations.
    if ("aisle" in r) values.aisle = text(r.aisle, 20) || null;
    if ("rack" in r) values.rack = text(r.rack, 20) || null;
    // From the stock list: a new item waits hidden for its aisle walk.
    if (!id && yes(r.needs_setup, false)) {
      values.needs_setup = 1;
      values.listed = 0;
    }
    if (id) {
      updated++;
      const cols = Object.keys(values);
      stmts.push(db.prepare(`UPDATE menu_items SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`).bind(...cols.map((c) => values[c]), id));
    } else {
      created++;
      insert(values, sku);
    }
  });

  const summary = { format, created, updated, hiddenNoPrice, soldOut, newCategories: [...newCats.values()].map((c) => c.name), errors };
  if (dryRun || errors.length > 0) return json({ ok: true, dryRun: true, ...summary });

  const catStmts = [...newCats.values()].map((c) =>
    db
      .prepare(
        `INSERT INTO categories (id, name, blurb, section, sort) VALUES (?, ?, NULL, 'grocery', (SELECT COALESCE(MAX(sort), 0) + 1 FROM categories))`,
      )
      .bind(c.id, c.name),
  );
  if (catStmts.length + stmts.length > 0) await db.batch([...catStmts, ...stmts]);
  return json({ ok: true, dryRun: false, ...summary });
}
