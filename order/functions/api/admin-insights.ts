/**
 * Admin: the Insights tab — expiring stock, stock levels, sales and what is
 * (or isn't) selling.
 *   GET ?days=7|30|90 -> everything for that sales period in one response.
 *
 * Sales count orders the shop accepted (confirmed onwards, not declined),
 * dated by when they were placed, in Sydney time. They are online orders
 * only: sales at the till are not in this app.
 */
import { checkAdminAuth, type AdminEnv } from "./_auth";
import { addDays, stockSettings, today } from "./_stock";
import { json, lineTotal, type OrderItem, type Section } from "./_util";

interface Env extends AdminEnv {
  DB: D1Database;
}

const SOLD = ["confirmed", "payment_received", "ready", "completed"];
const PERIODS = [7, 30, 90];

type ItemRow = {
  id: string;
  name: string;
  unit: string | null;
  price_cents: number;
  image_url: string | null;
  aisle: string | null;
  rack: string | null;
  available: number;
  listed: number;
  needs_setup: number;
  low_stock_at: number | null;
  category: string;
  section: Section;
  stock: number | null;
  batches: number;
  first_received: string | null;
  expiry_date: string | null;
};

/** Sydney calendar day of a D1 UTC timestamp ("2026-12-05 03:10:00"). */
const sydneyDay = (utc: string) => today(new Date(`${utc.replace(" ", "T")}Z`));

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!(await checkAdminAuth(request, env))) return json({ ok: false, error: "Unauthorized" }, 401);
  const db = env.DB;
  const daysParam = Number(new URL(request.url).searchParams.get("days"));
  const days = PERIODS.includes(daysParam) ? daysParam : 30;
  const settings = await stockSettings(db);
  const now = today();
  const urgentBy = addDays(now, settings.urgentDays);
  const soonBy = addDays(now, settings.soonDays);
  // Enough history for the longest "not moving" window and the sales period.
  const since = addDays(now, -Math.max(days, 60) - 1);

  const [itemsRes, expiringRes, ordersRes] = await Promise.all([
    db
      .prepare(
        `SELECT m.id, m.name, m.unit, m.price_cents, m.image_url, m.aisle, m.rack, m.available, m.listed, m.needs_setup,
                m.low_stock_at, m.expiry_date, c.name AS category, c.section,
                (SELECT SUM(qty) FROM stock_batches b WHERE b.item_id = m.id) AS stock,
                (SELECT COUNT(*) FROM stock_batches b WHERE b.item_id = m.id) AS batches,
                (SELECT MIN(received_at) FROM stock_batches b WHERE b.item_id = m.id) AS first_received
         FROM menu_items m JOIN categories c ON c.id = m.category_id`,
      )
      .all<ItemRow>(),
    db
      .prepare(
        `SELECT b.id AS batch_id, b.item_id, b.qty, b.expiry_date, b.received_at
         FROM stock_batches b WHERE b.qty > 0 AND b.expiry_date <= ? ORDER BY b.expiry_date`,
      )
      .bind(soonBy)
      .all<{ batch_id: string; item_id: string; qty: number; expiry_date: string; received_at: string }>(),
    db
      .prepare(
        `SELECT id, created_at, items_json, total_cents, fee_cents, status FROM orders
         WHERE created_at >= ? AND status IN (${SOLD.map(() => "?").join(",")})`,
      )
      .bind(`${since} 00:00:00`, ...SOLD)
      .all<{ id: string; created_at: string; items_json: string; total_cents: number; fee_cents: number }>(),
  ]);

  const items = new Map(itemsRes.results.map((i) => [i.id, i]));
  const brief = (i: ItemRow) => ({
    id: i.id,
    name: i.name,
    unit: i.unit,
    category: i.category,
    image_url: i.image_url,
    aisle: i.aisle,
    rack: i.rack,
    price_cents: i.price_cents,
  });

  // --- Expiring -----------------------------------------------------------
  const expiring = { expired: [] as unknown[], urgent: [] as unknown[], soon: [] as unknown[] };
  const place = (row: { expiry_date: string; [k: string]: unknown }) => {
    if (row.expiry_date < now) expiring.expired.push(row);
    else if (row.expiry_date <= urgentBy) expiring.urgent.push(row);
    else expiring.soon.push(row);
  };
  // Counted stock: one row per batch.
  for (const b of expiringRes.results) {
    const i = items.get(b.item_id);
    if (!i) continue;
    place({ ...brief(i), batch_id: b.batch_id, qty: b.qty, expiry_date: b.expiry_date, value_cents: Math.round(b.qty * i.price_cents) });
  }
  // No counted stock: the item's own expiry date, while it's on sale and not sold out.
  for (const i of itemsRes.results) {
    if (i.batches > 0 || i.needs_setup || !i.available || !i.expiry_date || i.expiry_date > soonBy) continue;
    place({ ...brief(i), batch_id: null, qty: null, expiry_date: i.expiry_date, value_cents: null });
  }
  for (const list of Object.values(expiring)) (list as { expiry_date: string }[]).sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));

  // --- Stock levels -------------------------------------------------------
  const groceries = itemsRes.results.filter((i) => i.section === "grocery");
  const tracked = groceries.filter((i) => i.batches > 0);
  const low = tracked
    .filter((i) => (i.stock ?? 0) > 0 && (i.stock ?? 0) <= (i.low_stock_at ?? settings.lowStockDefault))
    .map((i) => ({ ...brief(i), stock: i.stock, level: i.low_stock_at ?? settings.lowStockDefault }))
    .sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0));
  const out = groceries
    .filter((i) => !i.needs_setup && i.listed && ((i.batches > 0 && (i.stock ?? 0) <= 0) || !i.available))
    .map((i) => ({ ...brief(i), stock: i.stock ?? 0 }));
  const missing = groceries
    .filter((i) => !i.needs_setup && i.listed)
    .map((i) => ({
      ...brief(i),
      // Stock, expiry and shelf are optional for now, so only a missing photo
      // counts. To bring them back: !i.batches && "stock & expiry", !i.aisle && !i.rack && "aisle/rack".
      missing: [!i.image_url && "photo"].filter(Boolean) as string[],
    }))
    .filter((i) => i.missing.length > 0);
  const stockValue = tracked.reduce((s, i) => s + Math.max(0, i.stock ?? 0) * i.price_cents, 0);

  // --- Sales --------------------------------------------------------------
  const periodStart = addDays(now, -(days - 1));
  const daily = new Map<string, { revenue: number; orders: number }>();
  for (let d = periodStart; d <= now; d = addDays(d, 1)) daily.set(d, { revenue: 0, orders: 0 });
  const bySection: Record<string, number> = { menu: 0, grocery: 0, specials: 0 };
  const byCategory = new Map<string, number>();
  const byItem = new Map<string, { qty: number; revenue: number; orders: number; name: string }>();
  const lastSold = new Map<string, string>();
  let revenue = 0;
  let orders = 0;
  const todayStats = { revenue: 0, orders: 0 };

  for (const o of ordersRes.results) {
    const day = sydneyDay(o.created_at);
    const lines = JSON.parse(o.items_json) as OrderItem[];
    for (const l of lines) if (!lastSold.has(l.id) || lastSold.get(l.id)! < day) lastSold.set(l.id, day);
    if (day < periodStart) continue;
    orders++;
    revenue += o.total_cents;
    const d = daily.get(day);
    if (d) {
      d.revenue += o.total_cents;
      d.orders++;
    }
    if (day === now) {
      todayStats.revenue += o.total_cents;
      todayStats.orders++;
    }
    for (const l of lines) {
      const item = items.get(l.id);
      const section = l.section ?? item?.section ?? "menu";
      const amount = lineTotal(l);
      bySection[section] = (bySection[section] ?? 0) + amount;
      const cat = item?.category ?? "Other";
      byCategory.set(cat, (byCategory.get(cat) ?? 0) + amount);
      const t = byItem.get(l.id) ?? { qty: 0, revenue: 0, orders: 0, name: item?.name ?? l.name };
      t.qty += l.qty;
      t.revenue += amount;
      t.orders++;
      byItem.set(l.id, t);
    }
  }
  const top = [...byItem.entries()].map(([id, t]) => {
    const i = items.get(id);
    return { id, name: t.name, unit: i?.unit ?? null, section: i?.section ?? "menu", category: i?.category ?? "Other", image_url: i?.image_url ?? null, qty: Math.round(t.qty * 1000) / 1000, revenue_cents: t.revenue, orders: t.orders };
  });

  // --- Not moving: on sale with stock, stocked over N days ago, no sale in N days ---
  const notMoving = (n: number) => {
    const cutoff = addDays(now, -n);
    return tracked
      .filter((i) => i.listed && (i.stock ?? 0) > 0 && i.first_received && sydneyDay(i.first_received) <= cutoff)
      .filter((i) => !lastSold.has(i.id) || lastSold.get(i.id)! <= cutoff)
      .map((i) => ({ ...brief(i), stock: i.stock, last_sold: lastSold.get(i.id) ?? null, value_cents: Math.round((i.stock ?? 0) * i.price_cents) }))
      .sort((a, b) => b.value_cents - a.value_cents);
  };

  return json({
    ok: true,
    today: now,
    days,
    settings,
    expiring,
    stock: {
      tracked: tracked.length,
      groceries: groceries.length,
      toSetUp: groceries.filter((i) => i.needs_setup).length,
      valueCents: stockValue,
      low,
      out,
      missing,
    },
    sales: {
      revenue_cents: revenue,
      orders,
      average_cents: orders ? Math.round(revenue / orders) : 0,
      today: todayStats,
      daily: [...daily.entries()].map(([date, v]) => ({ date, revenue_cents: v.revenue, orders: v.orders })),
      bySection,
      byCategory: [...byCategory.entries()].map(([name, cents]) => ({ name, revenue_cents: cents })).sort((a, b) => b.revenue_cents - a.revenue_cents),
    },
    top: {
      byQty: [...top].sort((a, b) => b.qty - a.qty).slice(0, 15),
      byRevenue: [...top].sort((a, b) => b.revenue_cents - a.revenue_cents).slice(0, 15),
    },
    notMoving: { d30: notMoving(30), d60: notMoving(60) },
  });
};
