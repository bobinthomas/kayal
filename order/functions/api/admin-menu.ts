/**
 * Admin: menu, groceries and specials.
 *   GET  -> every item (listed or not) + categories (with their section)
 *   POST -> { action, ... }
 *     Items:      "list" | "unlist" | "availability" | "popular" | "image" | "create" | "update" | "delete"
 *     Categories: "category-create" | "category-update"
 *     Groceries:  "import" { rows, dryRun } — spreadsheet rows matched on SKU
 * "list"/"unlist" control storefront visibility; "availability" is the
 * in-stock toggle; "create" adds an admin item (id "custom-…", listed
 * immediately); "delete" only removes admin items — catalog dishes synced
 * from the main site are unlisted instead.
 */
import { checkAdminAuth, type AdminEnv } from "./_auth";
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
};

interface Body extends ItemFields {
  action?: string;
  id?: string;
  available?: boolean;
  popular?: boolean;
  blurb?: string;
  section?: string;
  rows?: ImportRow[];
  dryRun?: boolean;
}

/** One spreadsheet row (all text, as read from the CSV). */
type ImportRow = Record<string, string | undefined>;

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const MAX_IMPORT_ROWS = 1000;

// Site-relative path ("/images/...") or an https URL; anything else (e.g.
// "javascript:") is refused. Empty string clears the image.
function cleanImageUrl(v: unknown): string | null | false {
  const s = typeof v === "string" ? v.trim().slice(0, 500) : "";
  if (!s) return null;
  return /^(\/[^/]|https:\/\/)/.test(s) ? s : false;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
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
    const name = text(b.name, 120);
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
              m.available, m.listed, m.sku, m.unit, m.weight_adjusted, m.pickup_only, m.available_days, m.cutoff
       FROM menu_items m JOIN categories c ON c.id = m.category_id ORDER BY m.sort`,
    ).all<{ tags_json: string }>(),
  ]);
  return json({
    ok: true,
    categories: categories.results,
    items: items.results.map(({ tags_json, ...i }) => ({ ...i, tags: JSON.parse(tags_json) as string[] })),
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
    const id = `custom-${crypto.randomUUID().slice(0, 8)}`;
    const names = Object.keys(cols);
    await db
      .prepare(
        `INSERT INTO menu_items (id, ${names.join(", ")}, available, listed, sort)
         VALUES (?, ${names.map(() => "?").join(", ")}, 1, 1, (SELECT COALESCE(MAX(sort), 0) + 1 FROM menu_items))`,
      )
      .bind(id, ...names.map((n) => cols[n]))
      .run();
    return json({ ok: true, id });
  }

  if (b.action === "category-create" || b.action === "category-update") {
    const name = text(b.name, 80);
    const section = (b.section ?? "menu") as Section;
    if (!name) return json({ ok: false, error: "Category name is required." }, 400);
    if (!SECTIONS.includes(section)) return json({ ok: false, error: "Unknown section." }, 400);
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

  if (b.action === "import") return importGroceries(db, b.rows, b.dryRun !== false);

  if (!b.id) return json({ ok: false, error: "Missing item id." }, 400);
  const exists = await db.prepare(`SELECT id, sku FROM menu_items WHERE id = ?`).bind(b.id).first<{ id: string; sku: string | null }>();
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
      const names = Object.keys(cols);
      if (names.length === 0) return json({ ok: true });
      await db
        .prepare(`UPDATE menu_items SET ${names.map((n) => `${n} = ?`).join(", ")} WHERE id = ?`)
        .bind(...names.map((n) => cols[n]), b.id)
        .run();
      return json({ ok: true });
    }
    case "delete":
      if (!b.id.startsWith("custom-")) {
        return json({ ok: false, error: "Only items added here can be deleted; remove catalog dishes instead." }, 400);
      }
      await db.prepare(`DELETE FROM menu_items WHERE id = ?`).bind(b.id).run();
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
 * Grocery spreadsheet import. Rows are matched on SKU: existing items are
 * updated, new SKUs are added, unknown category names become new grocery
 * categories. With dryRun (the default) nothing is written — the admin sees
 * the summary and any row errors first.
 */
async function importGroceries(db: D1Database, rows: ImportRow[] | undefined, dryRun: boolean) {
  if (!Array.isArray(rows) || rows.length === 0) return json({ ok: false, error: "The file has no rows." }, 400);
  if (rows.length > MAX_IMPORT_ROWS) return json({ ok: false, error: `Import at most ${MAX_IMPORT_ROWS} rows at a time.` }, 400);

  const [cats, existing] = await Promise.all([
    db.prepare(`SELECT id, name, section FROM categories`).all<{ id: string; name: string; section: Section }>(),
    db.prepare(`SELECT id, sku FROM menu_items WHERE sku IS NOT NULL`).all<{ id: string; sku: string }>(),
  ]);
  const groceryCats = new Map(cats.results.filter((c) => c.section === "grocery").map((c) => [c.name.toLowerCase(), c.id]));
  const idBySku = new Map(existing.results.map((r) => [r.sku.toLowerCase(), r.id]));

  const errors: { row: number; error: string }[] = [];
  const newCats = new Map<string, { id: string; name: string }>();
  const seen = new Set<string>();
  const stmts: D1PreparedStatement[] = [];
  let created = 0;
  let updated = 0;

  rows.forEach((r, i) => {
    const line = i + 2; // spreadsheet row number (row 1 is the header)
    const sku = text(r.sku, 60);
    const name = text(r.name, 120);
    const category = text(r.category, 80);
    const price = Math.round(parseFloat(String(r.price ?? "").replace(/[$,\s]/g, "")) * 100);
    if (!sku) return errors.push({ row: line, error: "Missing SKU." });
    if (seen.has(sku.toLowerCase())) return errors.push({ row: line, error: `SKU "${sku}" appears twice in the file.` });
    seen.add(sku.toLowerCase());
    if (!name) return errors.push({ row: line, error: "Missing name." });
    if (!category) return errors.push({ row: line, error: "Missing category." });
    if (!validPrice(price)) return errors.push({ row: line, error: "Price must be a number, e.g. 4.99." });
    const image = cleanImageUrl(r.image_url);
    if (image === false) return errors.push({ row: line, error: "Image must be an https:// link or a /images/… path." });

    let catId = groceryCats.get(category.toLowerCase()) ?? newCats.get(category.toLowerCase())?.id;
    if (!catId) {
      catId = `${slug(category) || "groceries"}-${crypto.randomUUID().slice(0, 4)}`;
      newCats.set(category.toLowerCase(), { id: catId, name: category });
    }
    const values = {
      category_id: catId,
      name,
      description: text(r.description, 400) || null,
      price_cents: price,
      unit: text(r.unit, 40) || null,
      weight_adjusted: yes(r.weight_adjusted, false) ? 1 : 0,
      image_url: image,
      available: yes(r.available, true) ? 1 : 0,
      listed: yes(r.shown, true) ? 1 : 0,
    };
    const cols = Object.keys(values) as (keyof typeof values)[];
    const id = idBySku.get(sku.toLowerCase());
    if (id) {
      updated++;
      stmts.push(
        db.prepare(`UPDATE menu_items SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`).bind(...cols.map((c) => values[c]), id),
      );
    } else {
      created++;
      stmts.push(
        db
          .prepare(
            `INSERT INTO menu_items (id, sku, ${cols.join(", ")}, tags_json, sort)
             VALUES (?, ?, ${cols.map(() => "?").join(", ")}, '[]', (SELECT COALESCE(MAX(sort), 0) + 1 FROM menu_items))`,
          )
          .bind(`custom-${crypto.randomUUID().slice(0, 8)}`, sku, ...cols.map((c) => values[c])),
      );
    }
  });

  const summary = { created, updated, newCategories: [...newCats.values()].map((c) => c.name), errors };
  if (dryRun || errors.length > 0) return json({ ok: true, dryRun: true, ...summary });

  const catStmts = [...newCats.values()].map((c) =>
    db
      .prepare(
        `INSERT INTO categories (id, name, blurb, section, sort) VALUES (?, ?, NULL, 'grocery', (SELECT COALESCE(MAX(sort), 0) + 1 FROM categories))`,
      )
      .bind(c.id, c.name),
  );
  // One batch = one transaction: the whole file goes in, or none of it.
  await db.batch([...catStmts, ...stmts]);
  return json({ ok: true, dryRun: false, ...summary });
}
