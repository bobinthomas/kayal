"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  alertAction,
  dateText,
  daysUntil,
  fetchAlerts,
  fetchInsights,
  menuAction,
  money,
  setBatchQty,
  shelfText,
  smallImage,
  type AlertLog,
  type ExpiringRow,
  type InsightItem,
  type Insights,
} from "@/lib/api";

/**
 * Dashboard → Insights: what needs doing today (expired / expiring stock,
 * low and out of stock, items missing info) and how the shop is selling
 * (revenue, top sellers, slow movers). Phone-first, one column.
 */

const PERIODS = [7, 30, 90] as const;
type ExpTab = "expired" | "urgent" | "soon";

export default function InsightsBoard() {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (d: number) => {
    setBusy(true);
    const r = await fetchInsights(d);
    if (r.ok) {
      setData(r);
      setError(null);
    } else setError(r.error);
    setBusy(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(days), 0);
    return () => clearTimeout(t);
  }, [days, load]);

  const act = async (p: Promise<{ ok: boolean; error?: string }>) => {
    const r = await p;
    if (!r.ok) setError(r.error ?? "Something went wrong.");
    await load(days);
  };

  if (!data) return <p className="text-sm text-muted">{error ?? "Loading…"}</p>;
  const { expiring, stock, sales, top, notMoving, settings } = data;

  return (
    <div className="space-y-6 pb-16 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-night">Insights</h2>
        <button type="button" onClick={() => load(days)} disabled={busy} className="h-8 whitespace-nowrap rounded-lg border border-line px-3 text-[13px] font-semibold text-night disabled:opacity-50">
          {busy ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      {error && <p className="rounded-lg bg-chilli/10 px-3 py-2 font-medium text-chilli">{error}</p>}

      {/* ---- Today: what needs doing ---- */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile label="Expired on shelf" value={expiring.expired.length} tone={expiring.expired.length ? "bad" : "ok"} />
        <Tile label={`Expiring ≤ ${settings.urgentDays} days`} value={expiring.urgent.length} tone={expiring.urgent.length ? "warn" : "ok"} />
        <Tile label="Low stock" value={stock.low.length} tone={stock.low.length ? "warn" : "ok"} />
        <Tile label="Out of stock" value={stock.out.length} tone={stock.out.length ? "warn" : "ok"} />
      </div>

      <Expiring expiring={expiring} settings={settings} act={act} />

      <Card title={`Low stock (${stock.low.length})`} hint={`At or below each item's warning level (default ${settings.lowStockDefault}).`}>
        <ItemList
          rows={stock.low}
          empty="Nothing running low."
          right={(r) => (
            <span className="font-semibold text-chilli">
              {r.stock} <span className="font-normal text-muted">/ {r.level}</span>
            </span>
          )}
        />
      </Card>

      <Card title={`Out of stock (${stock.out.length})`} hint="On the shop but sold out. Add stock from the Menu tab.">
        <ItemList rows={stock.out} empty="Nothing sold out." right={() => <span className="font-semibold text-chilli">0</span>} />
      </Card>

      {(stock.missing.length > 0 || stock.toSetUp > 0) && (
        <Card title="Missing photos" hint="Groceries on sale without a photo.">
          {stock.toSetUp > 0 && (
            <p className="mb-2 rounded-lg bg-turmeric/15 px-3 py-2 text-[13px] font-medium text-[#8a5a00]">
              {stock.toSetUp} items from the stock list are still to set up (Menu → Groceries → To complete).
            </p>
          )}
          <ItemList rows={stock.missing.slice(0, 40)} empty="" right={(r) => <span className="text-right text-[12px] text-muted">{r.missing.join(", ")}</span>} />
          {stock.missing.length > 40 && <p className="mt-2 text-[13px] text-muted">…and {stock.missing.length - 40} more.</p>}
        </Card>
      )}

      {/* ---- Sales ---- */}
      <div className="flex items-center justify-between gap-2 pt-2">
        <h2 className="text-lg font-bold text-night">Sales</h2>
        <div role="radiogroup" aria-label="Period" className="flex rounded-lg bg-surface p-0.5">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={days === p}
              onClick={() => setDays(p)}
              className={`h-8 rounded-md px-3 text-[13px] font-semibold ${days === p ? "bg-white text-night shadow-sm" : "text-muted"}`}
            >
              {p} days
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile label={`Revenue, ${days} days`} value={money(sales.revenue_cents)} />
        <Tile label="Orders" value={sales.orders} />
        <Tile label="Average order" value={money(sales.average_cents)} />
        <Tile label="Today" value={money(sales.today.revenue)} sub={`${sales.today.orders} orders`} />
      </div>

      <Card title="Revenue per day">
        <DailyBars daily={sales.daily} />
      </Card>

      <Card title="Restaurant vs groceries" hint="Item sales before delivery fees and discounts.">
        <Split parts={[
          { label: "Restaurant", cents: (sales.bySection.menu ?? 0) + (sales.bySection.specials ?? 0) },
          { label: "Groceries", cents: sales.bySection.grocery ?? 0 },
        ]} />
      </Card>

      <TopSellers top={top} />

      <Card title="Sales by category">
        <CategoryBars rows={sales.byCategory.slice(0, 12)} />
      </Card>

      <NotMoving notMoving={notMoving} />

      <Card title="Stock on hand">
        <p className="text-night">
          <span className="text-xl font-bold">{money(stock.valueCents)}</span> at shelf prices, across {stock.tracked} tracked items
          {stock.groceries > stock.tracked ? ` (${stock.groceries - stock.tracked} groceries have no stock count yet)` : ""}.
        </p>
      </Card>

      <AlertsPanel />

      <p className="text-[12px] text-muted">
        Sales are online orders only (confirmed onwards, declined excluded), by the day they were placed. Sales at the till aren&apos;t included.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-white p-3">
      <h3 className="font-bold text-night">{title}</h3>
      {hint && <p className="mt-0.5 text-[13px] text-muted">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Tile({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: string; tone?: "ok" | "warn" | "bad" }) {
  const ring = tone === "bad" ? "border-chilli bg-chilli/5" : tone === "warn" ? "border-turmeric/60 bg-turmeric/10" : "border-line bg-white";
  return (
    <div className={`rounded-xl border p-3 ${ring}`}>
      <p className="text-[12px] font-medium text-muted">{label}</p>
      <p className="mt-1 text-xl font-bold text-night">{value}</p>
      {sub && <p className="text-[12px] text-muted">{sub}</p>}
    </div>
  );
}

function Thumb({ url }: { url: string | null }) {
  return (
    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-surface">
      {/* eslint-disable-next-line @next/next/no-img-element -- admin thumbnail */}
      {url && <img src={smallImage(url)} alt="" className="h-full w-full object-cover" loading="lazy" />}
    </div>
  );
}

function ItemList<T extends InsightItem>({ rows, empty, right }: { rows: T[]; empty: string; right: (r: T) => ReactNode }) {
  if (!rows.length) return empty ? <p className="text-muted">{empty}</p> : null;
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center gap-3 py-2">
          <Thumb url={r.image_url} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-night">
              {r.name}
              {r.unit ? <span className="font-normal text-muted"> {r.unit}</span> : null}
            </p>
            <p className="truncate text-[12px] text-muted">{[shelfText(r) || "No shelf set", r.category].join(" • ")}</p>
          </div>
          <div className="shrink-0">{right(r)}</div>
        </li>
      ))}
    </ul>
  );
}

function Expiring({
  expiring,
  settings,
  act,
}: {
  expiring: Insights["expiring"];
  settings: Insights["settings"];
  act: (p: Promise<{ ok: boolean; error?: string }>) => Promise<void>;
}) {
  const first: ExpTab = expiring.expired.length ? "expired" : expiring.urgent.length ? "urgent" : "soon";
  const [tab, setTab] = useState<ExpTab>(first);
  const labels: Record<ExpTab, string> = { expired: "Expired", urgent: `≤ ${settings.urgentDays} days`, soon: `≤ ${settings.soonDays} days` };
  const rows = expiring[tab];
  const value = rows.reduce((s, r) => s + (r.value_cents ?? 0), 0);
  return (
    <Card title="Expiring stock" hint="Earliest first. Each row is one delivery (batch).">
      <div role="tablist" className="mb-3 flex gap-1 rounded-lg bg-surface p-0.5">
        {(Object.keys(labels) as ExpTab[]).map((k) => (
          <button
            key={k}
            role="tab"
            type="button"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`h-8 flex-1 rounded-md text-[13px] font-semibold ${tab === k ? "bg-white text-night shadow-sm" : "text-muted"}`}
          >
            {labels[k]} ({expiring[k].length})
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="text-muted">Nothing here.</p>
      ) : (
        <>
          <p className="mb-1 text-[12px] text-muted">{money(value)} at shelf price.</p>
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <ExpiringItem key={r.batch_id ?? r.id} row={r} act={act} />
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function ExpiringItem({ row, act }: { row: ExpiringRow; act: (p: Promise<{ ok: boolean; error?: string }>) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const d = daysUntil(row.expiry_date);
  const when = d < 0 ? `expired ${-d}d ago` : d === 0 ? "expires today" : `in ${d}d`;
  const run = async (p: Promise<{ ok: boolean; error?: string }>) => {
    setBusy(true);
    await act(p);
    setBusy(false);
  };
  return (
    <li className="py-2">
      <div className="flex items-center gap-3">
        <Thumb url={row.image_url} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-night">
            {row.name}
            {row.unit ? <span className="font-normal text-muted"> {row.unit}</span> : null}
          </p>
          <p className="truncate text-[12px] text-muted">
            {row.qty != null ? `${row.qty} × · ` : ""}
            {shelfText(row) || "No shelf set"}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className={`font-semibold ${d < 0 ? "text-chilli" : "text-night"}`}>{dateText(row.expiry_date)}</p>
          <p className="text-[12px] text-muted">{when}</p>
        </div>
      </div>
      <div className="mt-2 flex gap-2 pl-[52px]">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            // Counted stock: zero that delivery. Otherwise mark the item sold out until it's restocked with a new date.
            run(row.batch_id ? setBatchQty(row.batch_id, 0, "expired") : menuAction({ action: "availability", id: row.id, available: false }))
          }
          className="h-8 whitespace-nowrap rounded-lg border border-chilli/40 px-3 text-[13px] font-semibold text-chilli disabled:opacity-50"
        >
          {row.batch_id ? "Removed from shelf" : "Mark sold out"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(menuAction({ action: "unlist", id: row.id }))}
          className="h-8 whitespace-nowrap rounded-lg border border-line px-3 text-[13px] font-semibold text-night disabled:opacity-50"
        >
          Hide from shop
        </button>
      </div>
    </li>
  );
}

/** Daily revenue: one bar per day, hover/tap for the figure. */
function DailyBars({ daily }: { daily: Insights["sales"]["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...daily.map((d) => d.revenue_cents));
  const h = hover !== null ? daily[hover] : null;
  const gap = daily.length > 40 ? "gap-px" : "gap-0.5";
  return (
    <div>
      <p className="h-5 text-[13px] text-night">
        {h ? (
          <>
            <strong>{dateText(h.date)}</strong>: {money(h.revenue_cents)} · {h.orders} {h.orders === 1 ? "order" : "orders"}
          </>
        ) : (
          <span className="text-muted">Tap a bar for the day&apos;s figure.</span>
        )}
      </p>
      <div className="relative mt-2 h-36 border-b border-line" onMouseLeave={() => setHover(null)}>
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-line" aria-hidden="true" />
        <span className="absolute -top-2 right-0 bg-white pl-1 text-[11px] text-muted">{money(max)}</span>
        <div className={`flex h-full items-end ${gap}`}>
          {daily.map((d, i) => (
            <button
              key={d.date}
              type="button"
              aria-label={`${dateText(d.date)}: ${money(d.revenue_cents)}, ${d.orders} orders`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onClick={() => setHover(i)}
              className="group flex h-full min-w-0 flex-1 items-end"
            >
              <span
                className={`block w-full rounded-t-[4px] ${hover === i ? "bg-night" : "bg-leaf"}`}
                style={{ height: d.revenue_cents ? `${Math.max(2, (d.revenue_cents / max) * 100)}%` : "0" }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted">
        <span>{dateText(daily[0]?.date ?? "")}</span>
        <span>{dateText(daily[daily.length - 1]?.date ?? "")}</span>
      </div>
    </div>
  );
}

/** Two numbers and their share — not worth a chart. */
function Split({ parts }: { parts: { label: string; cents: number }[] }) {
  const total = parts.reduce((s, p) => s + p.cents, 0);
  return (
    <div className="grid grid-cols-2 gap-3">
      {parts.map((p) => (
        <div key={p.label}>
          <p className="text-[12px] font-medium text-muted">{p.label}</p>
          <p className="text-lg font-bold text-night">{money(p.cents)}</p>
          <p className="text-[12px] text-muted">{total ? Math.round((p.cents / total) * 100) : 0}% of item sales</p>
        </div>
      ))}
    </div>
  );
}

function CategoryBars({ rows }: { rows: { name: string; revenue_cents: number }[] }) {
  if (!rows.length) return <p className="text-muted">No sales in this period.</p>;
  const max = Math.max(...rows.map((r) => r.revenue_cents), 1);
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.name} title={`${r.name}: ${money(r.revenue_cents)}`}>
          <div className="flex justify-between gap-2 text-[13px]">
            <span className="truncate text-night">{r.name}</span>
            <span className="shrink-0 font-semibold text-night">{money(r.revenue_cents)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-surface">
            <div className="h-2 rounded-full bg-leaf" style={{ width: `${(r.revenue_cents / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function TopSellers({ top }: { top: Insights["top"] }) {
  const [by, setBy] = useState<"qty" | "revenue">("revenue");
  const rows = (by === "qty" ? top.byQty : top.byRevenue).slice(0, 10);
  return (
    <Card title="Top sellers">
      <div className="mb-2 flex gap-1 rounded-lg bg-surface p-0.5">
        {(["revenue", "qty"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={by === k}
            onClick={() => setBy(k)}
            className={`h-8 flex-1 rounded-md text-[13px] font-semibold ${by === k ? "bg-white text-night shadow-sm" : "text-muted"}`}
          >
            By {k === "qty" ? "quantity" : "revenue"}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="text-muted">No sales in this period.</p>
      ) : (
        <ol className="divide-y divide-line">
          {rows.map((r, i) => (
            <li key={r.id} className="flex items-center gap-3 py-2">
              <span className="w-5 shrink-0 text-right font-bold text-muted">{i + 1}</span>
              <Thumb url={r.image_url} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-night">
                  {r.name}
                  {r.unit ? <span className="font-normal text-muted"> {r.unit}</span> : null}
                </p>
                <p className="truncate text-[12px] text-muted">
                  {r.category} · {r.orders} {r.orders === 1 ? "order" : "orders"}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-semibold text-night">{by === "qty" ? `${r.qty} sold` : money(r.revenue_cents)}</p>
                <p className="text-[12px] text-muted">{by === "qty" ? money(r.revenue_cents) : `${r.qty} sold`}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function NotMoving({ notMoving }: { notMoving: Insights["notMoving"] }) {
  const [win, setWin] = useState<"d30" | "d60">("d30");
  const rows = notMoving[win];
  const value = rows.reduce((s, r) => s + r.value_cents, 0);
  return (
    <Card title="Not moving" hint="In stock and on sale, stocked before the window, and no online sale in it. Biggest value first.">
      <div className="mb-2 flex gap-1 rounded-lg bg-surface p-0.5">
        {(["d30", "d60"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={win === k}
            onClick={() => setWin(k)}
            className={`h-8 flex-1 rounded-md text-[13px] font-semibold ${win === k ? "bg-white text-night shadow-sm" : "text-muted"}`}
          >
            No sale in {k === "d30" ? 30 : 60} days ({notMoving[k].length})
          </button>
        ))}
      </div>
      {rows.length > 0 && <p className="mb-1 text-[12px] text-muted">{money(value)} of stock at shelf price.</p>}
      <ItemList
        rows={rows.slice(0, 30)}
        empty="Everything in stock has sold recently."
        right={(r) => (
          <div className="text-right">
            <p className="font-semibold text-night">{money(r.value_cents)}</p>
            <p className="text-[12px] text-muted">
              {r.stock} left · {r.last_sold ? `last ${dateText(r.last_sold)}` : "never sold"}
            </p>
          </div>
        )}
      />
    </Card>
  );
}

function AlertsPanel() {
  const [info, setInfo] = useState<{ whatsappReady: boolean; emailReady: boolean; emailTo: string[]; logs: AlertLog[] } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await fetchAlerts();
    if (r.ok) setInfo(r);
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const run = async (action: "send" | "test") => {
    setBusy(true);
    setNote(null);
    const r = await alertAction(action);
    if (!r.ok) setNote(r.error);
    else if (action === "test") setNote("Test sent — check WhatsApp.");
    else setNote(r.sent === false ? (r.message ?? "Nothing to send.") : `Alert sent (${r.counts}).`);
    setBusy(false);
    await load();
  };

  return (
    <Card title="Daily stock alert" hint="Expiry and low-stock alerts by email, once a day at the time set in Settings, only when there is something to report.">
      {info && (
        <p className="mb-2 text-[13px]">
          Email:{" "}
          {info.emailReady ? (
            <span className="font-semibold text-leaf">{info.emailTo.join(", ")}</span>
          ) : (
            <span className="font-semibold text-chilli">not set up</span>
          )}
          {info.whatsappReady ? (
            <>
              {" "}
              · WhatsApp: <span className="font-semibold text-leaf">ready</span>
            </>
          ) : null}
          <span className="block text-muted">Change the recipients and alert types in Settings → Grocery stock.</span>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => run("send")} className="h-9 rounded-lg bg-leaf px-3 font-semibold text-white disabled:opacity-50">
          Send today&apos;s alert now
        </button>
        {info?.whatsappReady && (
          <button type="button" disabled={busy} onClick={() => run("test")} className="h-9 rounded-lg border border-line px-3 font-semibold text-night disabled:opacity-50">
            Send test WhatsApp
          </button>
        )}
      </div>
      {note && <p className="mt-2 font-medium text-night">{note}</p>}
      {info && info.logs.length > 0 && (
        <ul className="mt-3 space-y-1 text-[12px] text-muted">
          {info.logs.slice(0, 6).map((l, i) => (
            <li key={i}>
              {l.created_at.slice(0, 16)} UTC · {l.channel} ·{" "}
              <span className={l.status === "failed" ? "font-semibold text-chilli" : ""}>{l.status}</span>
              {l.detail ? ` — ${l.detail}` : ""}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
