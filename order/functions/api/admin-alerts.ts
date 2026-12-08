/**
 * Daily stock alert to the admin (expiry and/or low stock, per Settings): email,
 * plus WhatsApp via CallMeBot when it is set up.
 *
 *   GET  (admin)  -> recent alert log + whether WhatsApp is set up
 *   POST (admin)  { action: "send" }  -> send today's alert now
 *                 { action: "test" }  -> a short test WhatsApp
 *   POST with X-Cron-Token (the alerts Worker, every hour) -> sends once a
 *        day, at settings.stock.alertHour Sydney time, if anything is expiring.
 *
 * CallMeBot is free and unofficial: it only messages the number that
 * registered the API key. Secrets: CALLMEBOT_PHONE, CALLMEBOT_APIKEY,
 * CRON_TOKEN; the email copy uses RESEND_API_KEY / ORDER_TO_EMAIL.
 */
import { checkAdminAuth, type AdminEnv } from "./_auth";
import { sendMail } from "./_mail";
import { addDays, stockSettings, today } from "./_stock";
import { getSetting, json } from "./_util";

interface Env extends AdminEnv {
  DB: D1Database;
  CALLMEBOT_PHONE?: string;
  CALLMEBOT_APIKEY?: string;
  CRON_TOKEN?: string;
  RESEND_API_KEY?: string;
  ORDER_TO_EMAIL?: string;
}

const SITE = "https://order.kayal.com.au";
const MAX_LINES = 15;

/** qty is null for an item without counted stock (its own expiry date). */
type Row = { name: string; unit: string | null; qty: number | null; expiry_date: string; aisle: string | null; rack: string | null };

const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const where = (r: { aisle: string | null; rack: string | null }) => [r.aisle && `A${r.aisle}`, r.rack && `R${r.rack}`].filter(Boolean).join("/");
const line = (r: Row) => `• ${r.name}${r.unit ? ` ${r.unit}` : ""}${r.qty != null ? ` ×${r.qty}` : ""}${where(r) ? ` – ${where(r)}` : ""} (${shortDate(r.expiry_date)})`;

type LowRow = { name: string; unit: string | null; stock: number; level: number; aisle: string | null; rack: string | null };
const lowLine = (r: LowRow) => `• ${r.name}${r.unit ? ` ${r.unit}` : ""} – ${r.stock > 0 ? `${r.stock} left` : "sold out"}${where(r) ? ` – ${where(r)}` : ""}`;

/** Today's alert text, or null when there is nothing to report (or both alert types are off). */
async function buildAlert(db: D1Database): Promise<{ text: string; counts: string } | null> {
  const s = await stockSettings(db);
  const now = today();
  const rows = s.expiryAlerts
    ? (
        await db
          .prepare(
            `SELECT m.name, m.unit, b.qty, b.expiry_date, m.aisle, m.rack
             FROM stock_batches b JOIN menu_items m ON m.id = b.item_id
             WHERE b.qty > 0 AND b.expiry_date <= ?
             UNION ALL
             SELECT m.name, m.unit, NULL, m.expiry_date, m.aisle, m.rack
             FROM menu_items m
             WHERE m.expiry_date IS NOT NULL AND m.expiry_date <= ? AND m.needs_setup = 0 AND m.available = 1
               AND NOT EXISTS (SELECT 1 FROM stock_batches b WHERE b.item_id = m.id)
             ORDER BY 4, 1`,
          )
          .bind(addDays(now, s.soonDays), addDays(now, s.soonDays))
          .all<Row>()
      ).results
    : [];
  // Tracked groceries on sale at or below their warning level (sold out included).
  const lowRows = s.lowStockAlerts
    ? (
        await db
          .prepare(
            `SELECT name, unit, aisle, rack, stock, level FROM (
               SELECT m.name, m.unit, m.aisle, m.rack, COALESCE(m.low_stock_at, ?) AS level,
                      (SELECT COALESCE(SUM(qty), 0) FROM stock_batches b WHERE b.item_id = m.id) AS stock
               FROM menu_items m
               WHERE m.listed = 1 AND m.needs_setup = 0 AND EXISTS (SELECT 1 FROM stock_batches b WHERE b.item_id = m.id)
             ) WHERE stock <= level ORDER BY stock, name`,
          )
          .bind(s.lowStockDefault)
          .all<LowRow>()
      ).results
    : [];
  const expired = rows.filter((r) => r.expiry_date < now);
  const urgent = rows.filter((r) => r.expiry_date >= now && r.expiry_date <= addDays(now, s.urgentDays));
  const soon = rows.length - expired.length - urgent.length;
  const out = lowRows.filter((r) => r.stock <= 0);
  const low = lowRows.filter((r) => r.stock > 0);
  if (!expired.length && !urgent.length && !lowRows.length) return null;

  const lines = [`*Kayal stock alert* – ${shortDate(now)}`];
  let budget = MAX_LINES;
  const section = <T,>(title: string, list: T[], fmt: (r: T) => string) => {
    if (!list.length) return;
    const show = Math.max(budget, 3);
    lines.push("", `*${title} (${list.length})*`);
    for (const r of list.slice(0, show)) lines.push(fmt(r));
    if (list.length > show) lines.push(`…and ${list.length - show} more`);
    budget -= list.length;
  };
  section("EXPIRED – take off the shelf", expired, line);
  section(`Expiring in ${s.urgentDays} days`, urgent, line);
  if (soon > 0) lines.push("", `${soon} more expiring within ${s.soonDays} days.`);
  section("Sold out", out, lowLine);
  section("Low stock", low, lowLine);
  lines.push("", `${SITE}/dashboard/?tab=insights`);
  const counts = [
    s.expiryAlerts && `${expired.length} expired, ${urgent.length} urgent`,
    s.lowStockAlerts && `${out.length} sold out, ${low.length} low`,
  ]
    .filter(Boolean)
    .join("; ");
  return { text: lines.join("\n"), counts };
}

async function sendWhatsApp(env: Env, text: string): Promise<{ ok: boolean; detail: string }> {
  if (!env.CALLMEBOT_PHONE || !env.CALLMEBOT_APIKEY) return { ok: false, detail: "WhatsApp not set up (CALLMEBOT_PHONE / CALLMEBOT_APIKEY)." };
  try {
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(env.CALLMEBOT_PHONE)}&apikey=${encodeURIComponent(env.CALLMEBOT_APIKEY)}&text=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    const body = (await res.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
    // CallMeBot answers 200 even for some errors; the body says whether it queued.
    const ok = res.ok && /queued|sent/i.test(body);
    return { ok, detail: ok ? "sent" : body || `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, detail: String(e).slice(0, 200) };
  }
}

/** Settings → alert emails, else the restaurant's notification email. */
async function alertRecipients(env: Env, db: D1Database): Promise<string[]> {
  const s = await stockSettings(db);
  if (s.alertEmails.length) return s.alertEmails;
  const restaurant = await getSetting<{ email?: string }>(db, "restaurant", {});
  return [env.ORDER_TO_EMAIL || restaurant.email || "hello@kayal.com.au"];
}

async function sendEmail(env: Env, db: D1Database, subject: string, text: string): Promise<{ ok: boolean; detail: string }> {
  if (!env.RESEND_API_KEY) return { ok: false, detail: "Email not set up." };
  const to = await alertRecipients(env, db);
  const results = await Promise.all(to.map((t) => sendMail(env.RESEND_API_KEY!, t, "Kayal admin", subject, text.replace(/\*/g, "").split("\n"))));
  const failed = to.filter((_, i) => !results[i]);
  if (!failed.length) return { ok: true, detail: `sent to ${to.join(", ")}` };
  return { ok: failed.length < to.length, detail: `Not delivered to ${failed.join(", ")}.` };
}

/** kind "test" never counts as the day's alert. */
const log = (db: D1Database, channel: string, status: string, detail: string, kind: "expiry" | "test" = "expiry") =>
  db
    .prepare(`INSERT INTO alert_logs (id, kind, channel, status, detail) VALUES (?, ?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), kind, channel, status, detail.slice(0, 300))
    .run();

async function sendAlert(env: Env, db: D1Database) {
  const s = await stockSettings(db);
  if (!s.expiryAlerts && !s.lowStockAlerts) {
    return { ok: true, sent: false, message: "Expiry and low-stock alerts are both switched off in Settings." };
  }
  const alert = await buildAlert(db);
  if (!alert) {
    await log(db, "email", "skipped", "Nothing expired, expiring or low.");
    return { ok: true, sent: false, message: "Nothing expired, expiring soon or low on stock, so no alert was sent." };
  }
  const whatsappOn = !!(env.CALLMEBOT_PHONE && env.CALLMEBOT_APIKEY);
  const [wa, mail] = await Promise.all([
    whatsappOn ? sendWhatsApp(env, alert.text) : Promise.resolve(null),
    sendEmail(env, db, `Stock alert: ${alert.counts}`, alert.text),
  ]);
  await Promise.all([
    wa && log(db, "whatsapp", wa.ok ? "sent" : "failed", wa.ok ? alert.counts : wa.detail),
    log(db, "email", mail.ok ? "sent" : "failed", mail.ok ? `${alert.counts} – ${mail.detail}` : mail.detail),
  ]);
  return { ok: (wa?.ok ?? false) || mail.ok, sent: true, whatsapp: wa, email: mail, counts: alert.counts };
}

/** Constant-time compare for the cron token. */
async function tokenMatches(given: string, expected: string | undefined) {
  if (!expected || !given) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(given)), crypto.subtle.digest("SHA-256", enc.encode(expected))]);
  return crypto.subtle.timingSafeEqual(a, b);
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!(await checkAdminAuth(request, env))) return json({ ok: false, error: "Unauthorized" }, 401);
  const logs = await env.DB.prepare(`SELECT kind, channel, status, detail, created_at FROM alert_logs ORDER BY created_at DESC LIMIT 20`).all();
  return json({
    ok: true,
    whatsappReady: !!(env.CALLMEBOT_PHONE && env.CALLMEBOT_APIKEY),
    emailReady: !!env.RESEND_API_KEY,
    emailTo: await alertRecipients(env, env.DB),
    logs: logs.results,
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const db = env.DB;
  const cron = request.headers.get("X-Cron-Token");
  if (cron !== null) {
    if (!(await tokenMatches(cron, env.CRON_TOKEN))) return json({ ok: false, error: "Unauthorized" }, 401);
    const s = await stockSettings(db);
    const hour = Number(new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", hour: "numeric", hourCycle: "h23" }).format(new Date()));
    if (hour !== s.alertHour) return json({ ok: true, skipped: "not the alert hour" });
    // Once a day: any expiry alert already logged since Sydney midnight (≈ last 24h at this hour).
    const done = await db
      .prepare(`SELECT 1 FROM alert_logs WHERE kind = 'expiry' AND created_at >= datetime('now', '-20 hours') LIMIT 1`)
      .first();
    if (done) return json({ ok: true, skipped: "already sent today" });
    return json(await sendAlert(env, db));
  }

  if (!(await checkAdminAuth(request, env))) return json({ ok: false, error: "Unauthorized" }, 401);
  const b = (await request.json().catch(() => ({}))) as { action?: string };
  if (b.action === "test") {
    const wa = await sendWhatsApp(env, `Kayal: test message from the order dashboard (${today()}). Expiry alerts will arrive here.`);
    await log(db, "whatsapp", wa.ok ? "sent" : "failed", wa.ok ? "test message" : wa.detail, "test");
    return json({ ok: wa.ok, ...(wa.ok ? {} : { error: wa.detail }) });
  }
  if (b.action === "send") return json(await sendAlert(env, db));
  return json({ ok: false, error: "Unknown action." }, 400);
};
