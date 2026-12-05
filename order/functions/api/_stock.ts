/**
 * Grocery stock helpers: dates in shop time, batch bookkeeping, and taking
 * stock off (earliest expiry first) when an order is confirmed.
 * Leading underscore excludes this file from Pages Functions routing.
 */
import { getSetting, type OrderItem } from "./_util";

export interface StockSettings {
  /** Expiring within this many days = urgent (red). */
  urgentDays: number;
  /** Expiring within this many days = soon (amber). */
  soonDays: number;
  /** Low-stock level for items without their own. */
  lowStockDefault: number;
  /** Hour (Sydney time, 0–23) the daily alert goes out. */
  alertHour: number;
  /** Where the daily alert email goes; empty = the restaurant email. */
  alertEmails: string[];
  /** Include expired / expiring stock in the daily alert. */
  expiryAlerts: boolean;
  /** Include low and sold-out stock in the daily alert. */
  lowStockAlerts: boolean;
}

export const STOCK_DEFAULTS: StockSettings = {
  urgentDays: 7,
  soonDays: 30,
  lowStockDefault: 3,
  alertHour: 8,
  alertEmails: [],
  expiryAlerts: true,
  lowStockAlerts: true,
};

export async function stockSettings(db: D1Database): Promise<StockSettings> {
  return { ...STOCK_DEFAULTS, ...(await getSetting<Partial<StockSettings>>(db, "stock", {})) };
}

/** Today's date in Sydney as YYYY-MM-DD (expiry dates are shop-local days). */
export function today(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** YYYY-MM-DD plus n days. */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** A real calendar date in YYYY-MM-DD form, between 2020 and 2100. */
export function validDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v && v >= "2020-01-01" && v <= "2100-12-31";
}

/** A stock quantity: 0–100000, up to 3 decimals (loose items sold by weight). */
export const cleanQty = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100000 ? Math.round(v * 1000) / 1000 : null;

const newId = () => crypto.randomUUID();

/** Statements that add one batch (and its "received" move) to an item. */
export function addBatchStatements(db: D1Database, itemId: string, qty: number, expiryDate: string, note: string | null) {
  const batchId = newId();
  return [
    db
      .prepare(`INSERT INTO stock_batches (id, item_id, qty, qty_received, expiry_date, note) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(batchId, itemId, qty, qty, expiryDate, note),
    db.prepare(`INSERT INTO stock_moves (id, item_id, batch_id, delta, reason) VALUES (?, ?, ?, ?, 'received')`).bind(newId(), itemId, batchId, qty),
    // New stock puts a sold-out item back on sale.
    db.prepare(`UPDATE menu_items SET available = 1 WHERE id = ? AND ? > 0`).bind(itemId, qty),
  ];
}

/** Sold out when the last batch is used up (only for items that track batches). */
const soldOutWhenEmpty = (db: D1Database, itemId: string) =>
  db
    .prepare(
      `UPDATE menu_items SET available = 0
       WHERE id = ? AND EXISTS (SELECT 1 FROM stock_batches WHERE item_id = ?)
         AND COALESCE((SELECT SUM(qty) FROM stock_batches WHERE item_id = ?), 0) <= 0`,
    )
    .bind(itemId, itemId, itemId);

/**
 * Takes a confirmed order's grocery lines off stock, earliest-expiring batch
 * first (expired batches last). Items without batches (dishes, untracked groceries) are skipped; an
 * order for more than is on hand empties the batches without going negative.
 */
export async function deductForOrder(db: D1Database, orderId: string, items: OrderItem[]) {
  const ids = [...new Set(items.map((i) => i.id))];
  if (!ids.length) return;
  const batches = await db
    .prepare(
      // Earliest expiry first, but already-expired batches last: they should
      // be off the shelf, so they're only used if nothing else is left.
      `SELECT id, item_id, qty FROM stock_batches WHERE qty > 0 AND item_id IN (${ids.map(() => "?").join(",")})
       ORDER BY expiry_date < ?, expiry_date, received_at`,
    )
    .bind(...ids, today())
    .all<{ id: string; item_id: string; qty: number }>();
  if (!batches.results.length) return;

  const byItem = new Map<string, { id: string; qty: number }[]>();
  for (const b of batches.results) byItem.set(b.item_id, [...(byItem.get(b.item_id) ?? []), b]);

  const stmts: D1PreparedStatement[] = [];
  for (const line of items) {
    let need = line.qty;
    const list = byItem.get(line.id);
    if (!list) continue;
    for (const b of list) {
      if (need <= 0) break;
      const take = Math.min(b.qty, need);
      if (take <= 0) continue;
      b.qty = Math.round((b.qty - take) * 1000) / 1000;
      need = Math.round((need - take) * 1000) / 1000;
      stmts.push(
        db.prepare(`UPDATE stock_batches SET qty = ? WHERE id = ?`).bind(b.qty, b.id),
        db
          .prepare(`INSERT INTO stock_moves (id, item_id, batch_id, delta, reason, order_id) VALUES (?, ?, ?, ?, 'order', ?)`)
          .bind(newId(), line.id, b.id, -take, orderId),
      );
    }
    stmts.push(soldOutWhenEmpty(db, line.id));
  }
  if (stmts.length) await db.batch(stmts);
}

/** Puts back what deductForOrder took for an order (when it is declined after confirming). */
export async function restoreForOrder(db: D1Database, orderId: string) {
  const moves = await db
    .prepare(`SELECT item_id, batch_id, delta FROM stock_moves WHERE order_id = ? AND reason = 'order'`)
    .bind(orderId)
    .all<{ item_id: string; batch_id: string; delta: number }>();
  if (!moves.results.length) return;
  const stmts: D1PreparedStatement[] = [];
  for (const m of moves.results) {
    stmts.push(
      db.prepare(`UPDATE stock_batches SET qty = qty + ? WHERE id = ?`).bind(-m.delta, m.batch_id),
      db
        .prepare(`INSERT INTO stock_moves (id, item_id, batch_id, delta, reason, order_id) VALUES (?, ?, ?, ?, 'adjust', ?)`)
        .bind(newId(), m.item_id, m.batch_id, -m.delta, orderId),
      db.prepare(`UPDATE menu_items SET available = 1 WHERE id = ?`).bind(m.item_id),
    );
  }
  // Mark the original moves as returned so a second decline can't double up.
  stmts.push(db.prepare(`UPDATE stock_moves SET reason = 'order-returned' WHERE order_id = ? AND reason = 'order'`).bind(orderId));
  await db.batch(stmts);
}
