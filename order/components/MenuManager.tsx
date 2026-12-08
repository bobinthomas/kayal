"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import PhotoPicker from "@/components/PhotoPicker";
import {
  categoryAction,
  dateText,
  daysUntil,
  expiryLevel,
  fetchAdminMenu,
  menuAction,
  money,
  setBatchQty,
  shelfText,
  STOCK_DEFAULTS,
  stockOf,
  type AdminCategory,
  type AdminMenuItem,
  type DuplicateItem,
  type ExpiryLevel,
  type ItemInput,
  type Result,
  type Section,
  type StockBatch,
  type StockSettings,
} from "@/lib/api";

/**
 * Dashboard → Menu. Built for a phone: section tabs, search and filters, one
 * compact card per item (photo, in-stock switch, popular star, ••• for the
 * rest) and a floating "+ Add Item" button that opens the form in a bottom
 * sheet. Categories and the grocery spreadsheet are in Settings.
 */

const SECTIONS: Section[] = ["menu", "grocery", "specials"];
const TAB_LABEL: Record<Section, string> = { menu: "Restaurant", grocery: "Groceries", specials: "Specials" };
const ADD_TITLE: Record<Section, string> = { menu: "Add Dish", grocery: "Add Grocery Item", specials: "Add Special" };
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const DAY_LABEL: Record<(typeof DAYS)[number], string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
const field =
  "h-11 w-full rounded-lg border border-line bg-white px-3 text-[15px] text-night placeholder:text-muted focus:border-leaf focus:outline-none focus:ring-2 focus:ring-leaf/15";

type SaveResult = Result<object>;
type Save = (p: Promise<SaveResult>) => Promise<SaveResult>;
type Act = (p: Promise<SaveResult>) => Promise<boolean>;
/** Creates a category in the current section; an existing one with that name is reused. */
type CreateCategory = (name: string) => Promise<{ id: string; note?: string } | { error: string }>;
type Sheet = { mode: "add" } | { mode: "edit"; item: AdminMenuItem } | null;
/** Grocery list views. */
type View = "all" | "todo" | "expiring" | "low" | "nophoto";

const EXPIRY_STYLE: Record<ExpiryLevel, string> = {
  expired: "bg-chilli text-white",
  urgent: "bg-chilli/10 text-chilli",
  soon: "bg-turmeric/15 text-[#8a5a00]",
  ok: "text-muted",
};
/** Earliest expiry on the shelf: counted stock's batches, else the item's own date (none once counted stock is sold out). */
const nextExpiry = (i: AdminMenuItem) => i.batches[0]?.expiry_date ?? (i.tracked ? null : i.expiry_date) ?? null;
const isLow = (i: AdminMenuItem, s: StockSettings) => i.batches.length > 0 && stockOf(i) <= (i.low_stock_at ?? s.lowStockDefault);

export default function MenuManager() {
  const [cats, setCats] = useState<AdminCategory[]>([]);
  const [items, setItems] = useState<AdminMenuItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [section, setSection] = useState<Section>("grocery");
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [noPhoto, setNoPhoto] = useState(false);
  const [view, setView] = useState<View>("all");
  const [stockSettings, setStockSettings] = useState<StockSettings>(STOCK_DEFAULTS);
  const [msg, setMsg] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);

  const load = useCallback(async () => {
    const r = await fetchAdminMenu();
    if (r.ok) {
      setCats(r.categories);
      setItems(r.items);
      if (r.stockSettings) setStockSettings(r.stockSettings);
      // Keep an open edit sheet in step (stock changes made inside it).
      setSheet((sh) => (sh?.mode === "edit" ? { mode: "edit", item: r.items.find((i) => i.id === sh.item.id) ?? sh.item } : sh));
    } else setMsg(r.error);
    setLoaded(true);
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  // Quick actions (stock, star, hide, delete) report errors above the list.
  const act: Act = async (p) => {
    const r = await p;
    setMsg(r.ok ? null : r.error);
    await load();
    return r.ok;
  };

  // Form saves report their own errors (and duplicate warnings) in the sheet.
  const save: Save = async (p) => {
    const r = await p;
    if (r.ok) {
      setMsg(null);
      await load();
    }
    return r;
  };

  const createCategory: CreateCategory = async (name) => {
    const r = await categoryAction({ action: "category-create", name, section });
    if (r.ok && r.id) {
      await load();
      return { id: r.id };
    }
    if (!r.ok && r.existingId) return { id: r.existingId, note: `${r.error} It's selected.` };
    return { error: r.ok ? "Couldn't add the category." : r.error };
  };

  const closeSheet = useCallback(() => setSheet(null), []);

  const sectionCats = cats.filter((c) => c.section === section);
  const inSection = items.filter((i) => i.section === section);
  const q = query.trim().toLowerCase();
  const grocery = section === "grocery";
  const viewMatch = (i: AdminMenuItem) => {
    if (!grocery) return !noPhoto || !i.image_url;
    if (view === "todo") return !!i.needs_setup;
    // All items includes the ones still to set up (badged); other views are on-sale stock only.
    if (view === "all") return true;
    if (i.needs_setup) return false;
    if (view === "expiring") return expiryLevel(nextExpiry(i), stockSettings) !== "ok";
    if (view === "low") return isLow(i, stockSettings);
    if (view === "nophoto") return !i.image_url;
    return true;
  };
  const matches = (i: AdminMenuItem) =>
    (!q ||
      i.name.toLowerCase().includes(q) ||
      (i.sku ?? "").toLowerCase().includes(q) ||
      // "a3" or "aisle 3" finds what's on that aisle.
      shelfText(i).toLowerCase().replace(/isle |ack /g, "").replace(/ · /g, " ").includes(q.replace(/isle |ack /g, ""))) &&
    (!catFilter || i.category_id === catFilter) &&
    viewMatch(i);
  // "To complete" lists the stock-list items that are still hidden.
  const listed = inSection.filter((i) => (view === "todo" ? i.needs_setup : i.listed || (view === "all" && i.needs_setup)) && matches(i));
  // Catalog dishes come from the main site and are picked in the add sheet;
  // hidden items added here get their own group so they can be shown again.
  const catalogHidden = inSection.filter((i) => !i.listed && !i.id.startsWith("custom-"));
  const ownHidden = view === "todo" ? [] : inSection.filter((i) => !i.listed && !i.needs_setup && i.id.startsWith("custom-") && matches(i));
  const missingPhotos = inSection.filter((i) => i.listed && !i.image_url).length;
  const counts = {
    todo: inSection.filter((i) => i.needs_setup).length,
    expiring: inSection.filter((i) => i.listed && expiryLevel(nextExpiry(i), stockSettings) !== "ok").length,
    low: inSection.filter((i) => i.listed && isLow(i, stockSettings)).length,
    nophoto: missingPhotos,
  };
  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? "";
  const filtering = !!(q || catFilter || noPhoto || view !== "all");

  function switchSection(s: Section) {
    setSection(s);
    setQuery("");
    setCatFilter("");
    setNoPhoto(false);
    setView("all");
    setMsg(null);
  }

  return (
    <div className="pb-28 text-sm">
      <div role="tablist" aria-label="Section" className="no-scrollbar -mx-4 -mt-5 flex gap-6 overflow-x-auto overflow-y-hidden border-b border-line px-4">
        {SECTIONS.map((s) => {
          const active = section === s;
          return (
            <button
              key={s}
              role="tab"
              aria-selected={active}
              onClick={() => switchSection(s)}
              className={`-mb-px shrink-0 border-b-2 py-3 text-[15px] transition ${
                active ? "border-leaf font-bold text-leaf" : "border-transparent font-medium text-muted"
              }`}
            >
              {TAB_LABEL[s]} ({items.filter((i) => i.section === s && (i.listed || i.needs_setup)).length})
            </button>
          );
        })}
      </div>

      <div className="mt-4 space-y-2">
        <label className="relative block">
          <span className="sr-only">Search</span>
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={section === "grocery" ? "Search name or SKU" : "Search"}
            className="h-11 w-full rounded-lg bg-surface pl-9 pr-3 text-[15px] text-night placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-leaf/20"
          />
        </label>
        <div className="flex items-center gap-3">
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            aria-label="Filter by category"
            className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 text-night"
          >
            <option value="">All categories</option>
            {sectionCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {grocery ? (
            <select
              value={view}
              onChange={(e) => setView(e.target.value as View)}
              aria-label="Show"
              className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 text-night"
            >
              <option value="all">All items</option>
              <option value="todo">To complete ({counts.todo})</option>
              <option value="expiring">Expiring ({counts.expiring})</option>
              <option value="low">Low stock ({counts.low})</option>
              <option value="nophoto">No photo ({counts.nophoto})</option>
            </select>
          ) : (
            <label className="flex shrink-0 items-center gap-2 text-night">
              <input type="checkbox" checked={noPhoto} onChange={(e) => setNoPhoto(e.target.checked)} className="h-4 w-4 accent-leaf" />
              No photo only
            </label>
          )}
        </div>
        {grocery && counts.todo > 0 && view === "all" && (
          <button type="button" onClick={() => setView("todo")} className="block w-full rounded-lg bg-turmeric/15 px-3 py-2 text-left text-[13px] font-medium text-[#8a5a00]">
            {counts.todo} items from the stock list still need checking — tap to start
          </button>
        )}
        {grocery && view === "todo" && (
          <p className="text-[13px] text-muted">
            Tap an item, check the name, price and pack size, enter the expiry date, add a photo if you can, then Save & put on sale.
          </p>
        )}
        {!grocery && missingPhotos > 0 && !noPhoto && (
          <button type="button" onClick={() => setNoPhoto(true)} className="text-[13px] text-muted underline underline-offset-2">
            {missingPhotos} {missingPhotos === 1 ? "item has" : "items have"} no photo
          </button>
        )}
      </div>

      {msg && <p className="mt-3 rounded-lg bg-chilli/10 px-3 py-2 font-medium text-chilli">{msg}</p>}

      {loaded && listed.length === 0 && (
        <p className="mt-8 text-center text-muted">{filtering ? "No items match." : "Nothing here yet — tap + Add Item."}</p>
      )}

      {sectionCats.map((c) => {
        const group = listed.filter((i) => i.category_id === c.id);
        if (!group.length) return null;
        return (
          <section key={c.id} className="mt-5">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
              {c.name} ({group.length})
            </h3>
            <ul className="space-y-2">
              {group.map((i) => (
                <ItemCard key={i.id} item={i} catName={catName(i.category_id)} settings={stockSettings} act={act} onEdit={() => setSheet({ mode: "edit", item: i })} />
              ))}
            </ul>
          </section>
        );
      })}

      {ownHidden.length > 0 && (
        <section className="mt-8">
          <h3 className="text-xs font-bold uppercase tracking-wide text-muted">Hidden from customers ({ownHidden.length})</h3>
          <p className="mb-2 mt-0.5 text-[13px] text-muted">Show one again from its ••• menu.</p>
          <ul className="space-y-2">
            {ownHidden.map((i) => (
              <ItemCard key={i.id} item={i} catName={catName(i.category_id)} settings={stockSettings} act={act} onEdit={() => setSheet({ mode: "edit", item: i })} />
            ))}
          </ul>
        </section>
      )}

      <button
        type="button"
        onClick={() => setSheet({ mode: "add" })}
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] right-4 z-30 flex h-12 items-center gap-1.5 rounded-xl bg-leaf px-5 font-semibold text-white shadow-lg shadow-leaf/30 active:scale-95 sm:right-[max(1rem,calc(50vw-23rem))]"
      >
        <span className="text-xl leading-none">+</span> Add Item
      </button>

      {sheet && (
        <BottomSheet title={sheet.mode === "add" ? ADD_TITLE[section] : "Edit item"} onClose={closeSheet}>
          {sheet.mode === "add" ? (
            <ItemForm
              key={section}
              section={section}
              cats={sectionCats}
              settings={stockSettings}
              submitLabel="+ Add Item"
              top={section !== "grocery" && catalogHidden.length > 0 ? <CatalogPicker items={catalogHidden} cats={sectionCats} act={act} /> : null}
              onCreateCategory={createCategory}
              onSubmit={(v) => save(menuAction({ action: "create", ...v }))}
              onCancel={closeSheet}
            />
          ) : (
            <ItemForm
              key={sheet.item.id}
              section={sheet.item.section}
              cats={sectionCats}
              item={sheet.item}
              settings={stockSettings}
              submitLabel={sheet.item.needs_setup ? "Save & put on sale" : "Save"}
              onCreateCategory={createCategory}
              onBatch={(batchId, qty, reason) => act(setBatchQty(batchId, qty, reason))}
              onSubmit={async (v) => {
                const r = await save(menuAction({ action: "update", id: sheet.item.id, ...v }));
                if (r.ok) setSheet(null);
                return r;
              }}
              onCancel={closeSheet}
            />
          )}
        </BottomSheet>
      )}
    </div>
  );
}

/** One item: photo (tap to change), name and details (tap to edit), stock switch, star, ••• menu. */
function ItemCard({
  item,
  catName,
  settings,
  act,
  onEdit,
}: {
  item: AdminMenuItem;
  catName: string;
  settings: StockSettings;
  act: Act;
  onEdit: () => void;
}) {
  const popular = item.tags.includes("popular");
  const grocery = item.section === "grocery";
  const expiry = nextExpiry(item);
  const level = expiryLevel(expiry, settings);
  const qty = stockOf(item);
  const shelf = shelfText(item);
  const meta = [
    money(item.price_cents),
    item.unit,
    item.weight_adjusted ? "by weight" : null,
    item.available_days && item.available_days.split(",").map((d) => d[0].toUpperCase() + d.slice(1)).join(", "),
    catName,
  ]
    .filter(Boolean)
    .join(" • ");

  return (
    <li className={`flex items-center gap-3 rounded-xl border border-line bg-white p-2.5 ${item.listed ? "" : "opacity-70"}`}>
      <PhotoPicker variant="thumb" url={item.image_url} onChange={(url) => act(menuAction({ action: "image", id: item.id, imageUrl: url ?? "" }))} />
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
        <p className="line-clamp-2 font-semibold leading-snug text-night">{item.name}</p>
        <p className="mt-0.5 truncate text-[13px] text-muted">{meta}</p>
        {grocery && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-none">
            {item.needs_setup ? <span className="rounded bg-turmeric/15 px-1.5 py-1 font-semibold text-[#8a5a00]">To set up</span> : null}
            {shelf && <span className="text-night/70">{shelf}</span>}
            {item.batches.length > 0 && (
              <span className={isLow(item, settings) ? "font-semibold text-chilli" : "text-night/70"}>{qty} in stock</span>
            )}
            {expiry && (
              <span className={`rounded px-1.5 py-1 font-medium ${EXPIRY_STYLE[level]}`}>
                {level === "expired" ? "Expired " : "Exp "}
                {dateText(expiry)}
              </span>
            )}
          </p>
        )}
      </button>
      <Switch
        on={!!item.available}
        onLabel={item.section === "grocery" ? "In stock" : "Available"}
        onToggle={() => act(menuAction({ action: "availability", id: item.id, available: !item.available }))}
      />
      {item.listed && (
        <button
          type="button"
          aria-pressed={popular}
          aria-label={popular ? `${item.name} is popular — tap to unmark` : `Mark ${item.name} popular`}
          onClick={() => act(menuAction({ action: "popular", id: item.id, popular: !popular }))}
          className={`grid h-9 w-8 shrink-0 place-items-center rounded-lg text-xl ${popular ? "text-turmeric" : "text-muted/60"}`}
        >
          {popular ? "★" : "☆"}
        </button>
      )}
      <Overflow item={item} act={act} onEdit={onEdit} />
    </li>
  );
}

function Switch({ on, onLabel, onToggle }: { on: boolean; onLabel: string; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={onLabel} onClick={onToggle} className="flex w-12 shrink-0 flex-col items-center gap-1">
      <span className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-leaf" : "bg-line"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
      <span className={`text-[10px] leading-none ${on ? "text-muted" : "font-semibold text-chilli"}`}>{on ? onLabel : "Sold out"}</span>
    </button>
  );
}

/** The ••• menu: edit, hide/show, and delete (items added here only — catalog dishes are hidden instead). */
function Overflow({ item, act, onEdit }: { item: AdminMenuItem; act: Act; onEdit: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const own = item.id.startsWith("custom-");
  const close = () => {
    setOpen(false);
    setConfirmDelete(false);
  };
  const entry = "block w-full px-4 py-2.5 text-left text-[15px] hover:bg-surface";

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-label={`More actions for ${item.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid h-9 w-8 place-items-center rounded-lg text-base tracking-tighter text-muted hover:bg-surface"
      >
        •••
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={close} aria-hidden="true" />
          <div role="menu" className="absolute right-0 top-full z-40 mt-1 w-52 overflow-hidden rounded-lg border border-line bg-white py-1 shadow-lg">
            <button
              type="button"
              role="menuitem"
              className={entry}
              onClick={() => {
                close();
                onEdit();
              }}
            >
              Edit
            </button>
            <button
              type="button"
              role="menuitem"
              className={entry}
              onClick={() => {
                close();
                void act(menuAction({ action: item.listed ? "unlist" : "list", id: item.id }));
              }}
            >
              {item.listed ? "Hide from customers" : "Show to customers"}
            </button>
            {own &&
              (confirmDelete ? (
                <button
                  type="button"
                  role="menuitem"
                  className={`${entry} bg-chilli/10 font-semibold text-chilli`}
                  onClick={() => {
                    close();
                    void act(menuAction({ action: "delete", id: item.id }));
                  }}
                >
                  Tap again to delete for good
                </button>
              ) : (
                <button type="button" role="menuitem" className={`${entry} text-chilli`} onClick={() => setConfirmDelete(true)}>
                  Delete
                </button>
              ))}
          </div>
        </>
      )}
    </div>
  );
}

function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[92dvh] max-w-lg flex-col rounded-t-2xl bg-white text-sm shadow-2xl">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line" aria-hidden="true" />
        <div className="flex items-center justify-between px-4 pb-2 pt-1">
          <h2 className="text-base font-bold text-night">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg text-lg text-muted hover:bg-surface">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Restaurant/specials: show a dish from the main-site catalog instead of typing it in. */
function CatalogPicker({ items, cats, act }: { items: AdminMenuItem[]; cats: AdminCategory[]; act: Act }) {
  const [pick, setPick] = useState("");
  return (
    <div className="space-y-2 rounded-xl bg-surface p-3">
      <p className="font-semibold text-night">From the menu catalog</p>
      <div className="flex gap-2">
        <select value={pick} onChange={(e) => setPick(e.target.value)} className={`${field} min-w-0 flex-1`} aria-label="Catalog dish">
          <option value="">Select a dish… ({items.length} not shown)</option>
          {cats.map((c) => {
            const group = items.filter((i) => i.category_id === c.id);
            if (!group.length) return null;
            return (
              <optgroup key={c.id} label={c.name}>
                {group.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} — {money(i.price_cents)}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>
        <button
          type="button"
          disabled={!pick}
          onClick={async () => {
            if (await act(menuAction({ action: "list", id: pick }))) setPick("");
          }}
          className="h-11 shrink-0 rounded-lg bg-leaf px-4 font-semibold text-white disabled:opacity-40"
        >
          Show
        </button>
      </div>
      <p className="text-[13px] text-muted">Or add a new one below.</p>
    </div>
  );
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium text-night/80">{label}</span>
      {children}
    </label>
  );
}

const NEW_CATEGORY = "__new__";

/**
 * Add / edit form (inside the bottom sheet); shows the grocery or specials
 * fields for that section. Built for adding stock from a phone in the aisle:
 * photo first, the category stays selected between adds, and a new category
 * can be made without leaving the form. Warns before moving an item to
 * another category and before adding a second item with the same name and
 * pack size.
 */
function ItemForm({
  section,
  cats,
  item,
  settings,
  submitLabel,
  top,
  onSubmit,
  onCreateCategory,
  onBatch,
  onCancel,
}: {
  section: Section;
  cats: AdminCategory[];
  item?: AdminMenuItem;
  settings: StockSettings;
  submitLabel: string;
  top?: ReactNode;
  onSubmit: (v: ItemInput) => Promise<SaveResult>;
  onCreateCategory: CreateCategory;
  onBatch?: (batchId: string, qty: number, reason: "adjust" | "expired") => Promise<boolean>;
  onCancel: () => void;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [categoryId, setCategoryId] = useState(item?.category_id ?? cats[0]?.id ?? "");
  // No categories yet: start straight on "new category".
  const [newCat, setNewCat] = useState<string | null>(cats.length === 0 ? "" : null);
  const [catNote, setCatNote] = useState<string | null>(null);
  const [name, setName] = useState(item?.name ?? "");
  const [desc, setDesc] = useState(item?.description ?? "");
  const [price, setPrice] = useState(item ? (item.price_cents / 100).toFixed(2) : "");
  const [image, setImage] = useState<string | null>(item?.image_url ?? null);
  const [veg, setVeg] = useState(item?.tags.includes("veg") ?? false);
  const [spicy, setSpicy] = useState(item?.tags.includes("spicy") ?? false);
  const [sku, setSku] = useState(item?.sku ?? "");
  const [unit, setUnit] = useState(item?.unit ?? "");
  const [weighed, setWeighed] = useState(!!item?.weight_adjusted);
  const [pickupOnly, setPickupOnly] = useState(!!item?.pickup_only);
  const [days, setDays] = useState<string[]>(item?.available_days?.split(",") ?? (section === "specials" ? ["sat", "sun"] : []));
  const [cutDay, setCutDay] = useState(item?.cutoff?.split(" ")[0] ?? "");
  const [cutTime, setCutTime] = useState(item?.cutoff?.split(" ")[1] ?? "18:00");
  const [aisle, setAisle] = useState(item?.aisle ?? "");
  const [rack, setRack] = useState(item?.rack ?? "");
  const [lowAt, setLowAt] = useState(item?.low_stock_at != null ? String(item.low_stock_at) : "");
  // Groceries: expiry date is required; a counted quantity is optional and uses it.
  const [expiry, setExpiry] = useState(item?.expiry_date ?? item?.batches[0]?.expiry_date ?? "");
  const [qty, setQty] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Editing: the category was changed and the admin hasn't confirmed the move yet. */
  const [confirmMove, setConfirmMove] = useState(false);
  /** The server found an item with the same name and pack size. */
  const [dup, setDup] = useState<DuplicateItem | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  const catLabel = (id: string) => cats.find((c) => c.id === id)?.name ?? "another category";
  const moving = !!item && categoryId !== item.category_id;

  async function addCategory() {
    const n = (newCat ?? "").trim();
    if (!n) return;
    setBusy(true);
    const r = await onCreateCategory(n);
    setBusy(false);
    if ("error" in r) return setCatNote(r.error);
    setCategoryId(r.id);
    setNewCat(null);
    setCatNote(r.note ?? null);
  }

  async function save(opts: { moveConfirmed?: boolean; allowDuplicate?: boolean } = {}) {
    if (newCat !== null) return setError("Finish adding the new category first (or cancel it).");
    const priceCents = Math.round(parseFloat(price) * 100);
    if (!Number.isFinite(priceCents)) return setError("Enter the price as a number, e.g. 12.50.");
    setError(null);
    if (moving && !opts.moveConfirmed) {
      setConfirmMove(true);
      return;
    }
    // Keep tags this form doesn't manage (e.g. popular, signature).
    const otherTags = (item?.tags ?? []).filter((t) => t !== "veg" && t !== "spicy");
    const v: ItemInput = {
      categoryId,
      name,
      description: desc,
      priceCents,
      imageUrl: image ?? "",
      tags: [...otherTags, ...(veg ? ["veg"] : []), ...(spicy ? ["spicy"] : [])],
    };
    if (section === "grocery") {
      Object.assign(v, { sku, unit, weightAdjusted: weighed, aisle, rack });
      const low = lowAt.trim() === "" ? null : parseFloat(lowAt);
      if (low !== null && !(low >= 0)) return setError("Low-stock level must be a number.");
      v.lowStockAt = low;
      if (!expiry) return setError("Enter the expiry date (it's on the pack).");
      const expiryChanged = expiry !== (item?.expiry_date ?? item?.batches[0]?.expiry_date ?? "");
      if (expiryChanged && daysUntil(expiry) < 0 && !window.confirm(`That date (${dateText(expiry)}) has already passed. Save it anyway?`)) return;
      v.expiryDate = expiry;
      const n = parseFloat(qty);
      if (qty.trim()) {
        if (!(n > 0)) return setError("Stock & shelf: the quantity must be a number above 0 (or leave it empty).");
        v.stock = { qty: n, expiryDate: expiry };
      }
    }
    if (section === "specials") Object.assign(v, { pickupOnly, availableDays: days, cutoff: cutDay ? `${cutDay} ${cutTime}` : "" });
    if (opts.allowDuplicate) v.allowDuplicate = true;
    setBusy(true);
    const r = await onSubmit(v);
    setBusy(false);
    if (!r.ok) {
      if (r.duplicate) setDup(r.duplicate);
      else setError(r.error);
      return;
    }
    setDup(null);
    setConfirmMove(false);
    setCatNote(null);
    if (!item) {
      // Ready for the next product on the shelf: same category, empty fields.
      setAdded(`${name.trim()}${unit.trim() ? ` (${unit.trim()})` : ""}`);
      setName("");
      setDesc("");
      setPrice("");
      setImage(null);
      setVeg(false);
      setSpicy(false);
      setSku("");
      setUnit("");
      setWeighed(false);
      // Same shelf for the next product; new quantity and date.
      setQty("");
      setExpiry("");
      setLowAt("");
      bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void save();
  }

  // Any edit after a warning or "added" note makes it stale.
  const touched = () => {
    setDup(null);
    setAdded(null);
  };

  return (
    <form onSubmit={submit} onChange={touched} className="flex min-h-0 flex-1 flex-col">
      <div ref={bodyRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4 pt-1">
        {added && (
          <p role="status" className="rounded-lg bg-brand-soft px-3 py-2 font-medium text-leaf">
            ✓ Added {added}. Next item — still in {catLabel(categoryId)}.
          </p>
        )}
        {top}

        <div>
          <span className="mb-1 block text-[13px] font-medium text-night/80">Photo (Optional)</span>
          <PhotoPicker variant="box" url={image} onChange={(url) => setImage(url)} />
        </div>

        <div>
          <span className="mb-1 block text-[13px] font-medium text-night/80">Category</span>
          {newCat === null ? (
            <select
              value={categoryId}
              onChange={(e) => {
                setCatNote(null);
                if (e.target.value === NEW_CATEGORY) setNewCat("");
                else {
                  setCategoryId(e.target.value);
                  setConfirmMove(false);
                }
              }}
              className={field}
              aria-label="Category"
            >
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value={NEW_CATEGORY}>+ New category…</option>
            </select>
          ) : (
            <div className="flex gap-2">
              <input
                autoFocus
                aria-label="New category name"
                placeholder="New category, e.g. Frozen"
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void addCategory();
                  }
                }}
                className={`${field} min-w-0 flex-1`}
              />
              <button
                type="button"
                disabled={busy || !newCat.trim()}
                onClick={addCategory}
                className="h-11 shrink-0 rounded-lg bg-leaf px-3 font-semibold text-white disabled:opacity-40"
              >
                Add
              </button>
              {cats.length > 0 && (
                <button
                  type="button"
                  aria-label="Cancel new category"
                  className="h-11 shrink-0 rounded-lg border border-line px-3"
                  onClick={() => {
                    setNewCat(null);
                    setCatNote(null);
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          )}
          {catNote && <p className="mt-1 text-[13px] text-night/70">{catNote}</p>}
        </div>

        {confirmMove && moving && (
          <div role="alert" className="space-y-2 rounded-lg border border-chilli/40 bg-chilli/5 p-3">
            <p>
              <strong>{item.name}</strong> is in <strong>{catLabel(item.category_id)}</strong>. Saving moves it to{" "}
              <strong>{catLabel(categoryId)}</strong> — it will no longer show under {catLabel(item.category_id)}.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => save({ moveConfirmed: true })} className="h-9 rounded-lg bg-chilli px-3 font-semibold text-white">
                Yes, move it
              </button>
              <button
                type="button"
                className="h-9 rounded-lg border border-line bg-white px-3"
                onClick={() => {
                  setCategoryId(item.category_id);
                  setConfirmMove(false);
                }}
              >
                Keep in {catLabel(item.category_id)}
              </button>
            </div>
          </div>
        )}

        <Labeled label="Name">
          <input required value={name} onChange={(e) => setName(e.target.value)} className={field} autoComplete="off" />
        </Labeled>
        <div className={section === "grocery" ? "grid grid-cols-2 gap-3" : ""}>
          <Labeled label="Price">
            <input required placeholder="e.g. 12.50" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={field} />
          </Labeled>
          {section === "grocery" && (
            <Labeled label="Pack Size">
              <input placeholder="e.g. 1 kg" value={unit} onChange={(e) => setUnit(e.target.value)} className={field} />
            </Labeled>
          )}
        </div>
        {section === "grocery" && (
          <Labeled label="Expiry date">
            <input required type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className={field} />
          </Labeled>
        )}
        <Labeled label="Description (Optional)">
          <input value={desc} onChange={(e) => setDesc(e.target.value)} className={field} />
        </Labeled>

        {section === "grocery" && (
          <label className="flex items-start gap-2 text-night">
            <input type="checkbox" checked={weighed} onChange={(e) => setWeighed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-leaf" />
            {/* One text box, so the label and its note wrap as a sentence on narrow phones. */}
            <span>
              Priced by weight <span className="text-muted">— final price set after weighing</span>
            </span>
          </label>
        )}

        {section === "grocery" && (
          <StockFields
            item={item}
            settings={settings}
            sku={sku}
            aisle={aisle}
            rack={rack}
            qty={qty}
            lowAt={lowAt}
            set={{ sku: setSku, aisle: setAisle, rack: setRack, qty: setQty, lowAt: setLowAt }}
            onBatch={onBatch}
          />
        )}

        {section === "specials" && (
          <div className="space-y-3 rounded-lg bg-surface p-3">
            <div>
              <span className="mb-1 block text-[13px] font-medium text-night/80">Served on</span>
              <div className="flex flex-wrap gap-x-3 gap-y-2">
                {DAYS.map((d) => (
                  <label key={d} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      className="accent-leaf"
                      checked={days.includes(d)}
                      onChange={(e) => setDays((ds) => (e.target.checked ? [...ds, d] : ds.filter((x) => x !== d)))}
                    />
                    {DAY_LABEL[d]}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <span className="mb-1 block text-[13px] font-medium text-night/80">Order by (Sydney time)</span>
              <div className="flex gap-2">
                <select value={cutDay} onChange={(e) => setCutDay(e.target.value)} className={field} aria-label="Cut-off day">
                  <option value="">No cut-off</option>
                  {DAYS.map((d) => (
                    <option key={d} value={d}>
                      {DAY_LABEL[d]}
                    </option>
                  ))}
                </select>
                {cutDay && <input type="time" aria-label="Cut-off time" value={cutTime} onChange={(e) => setCutTime(e.target.value)} className={field} />}
              </div>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-leaf" checked={pickupOnly} onChange={(e) => setPickupOnly(e.target.checked)} />
              Pickup only
            </label>
          </div>
        )}

        {section !== "grocery" && (
          <div className="flex gap-5 text-night">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-leaf" checked={veg} onChange={(e) => setVeg(e.target.checked)} /> Veg
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-leaf" checked={spicy} onChange={(e) => setSpicy(e.target.checked)} /> Spicy
            </label>
          </div>
        )}

        {dup && (
          <div role="alert" className="space-y-2 rounded-lg border border-chilli/40 bg-chilli/5 p-3">
            <p>
              <strong>
                {dup.name}
                {dup.unit ? ` (${dup.unit})` : ""}
              </strong>{" "}
              is already in <strong>{dup.category}</strong>. Is this a different product?
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => save({ moveConfirmed: true, allowDuplicate: true })}
                className="h-9 rounded-lg bg-chilli px-3 font-semibold text-white"
              >
                {item ? "Save anyway" : "Add anyway"}
              </button>
              <button type="button" className="h-9 rounded-lg border border-line bg-white px-3" onClick={() => setDup(null)}>
                Go back and change it
              </button>
            </div>
          </div>
        )}
        {error && <p className="font-medium text-chilli">{error}</p>}
      </div>

      <div className="flex gap-2 border-t border-line px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3">
        <button type="button" onClick={onCancel} className="h-11 flex-1 rounded-lg border border-line font-semibold text-night">
          Cancel
        </button>
        <button type="submit" disabled={busy} className="h-11 flex-[2] rounded-lg bg-leaf font-semibold text-white disabled:opacity-60">
          {busy ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

/**
 * Optional grocery details at the end of the form, collapsed: SKU, shelf
 * location, counted stock (batches on hand, recount or remove expired ones,
 * and a new quantity, dated by the expiry date above) and the low-stock
 * level. The closed row sums up what's already filled in.
 */
function StockFields({
  item,
  settings,
  sku,
  aisle,
  rack,
  qty,
  lowAt,
  set,
  onBatch,
}: {
  item?: AdminMenuItem;
  settings: StockSettings;
  sku: string;
  aisle: string;
  rack: string;
  qty: string;
  lowAt: string;
  set: Record<"sku" | "aisle" | "rack" | "qty" | "lowAt", (v: string) => void>;
  onBatch?: (batchId: string, qty: number, reason: "adjust" | "expired") => Promise<boolean>;
}) {
  const [adding, setAdding] = useState(false);
  const batches = item?.batches ?? [];
  const showNew = batches.length === 0 || adding || !!qty;
  const filled = [
    sku.trim() && `SKU ${sku.trim()}`,
    aisle.trim() && `Aisle ${aisle.trim()}`,
    rack.trim() && `Rack ${rack.trim()}`,
    batches.length > 0 && `${stockOf({ batches })} in stock`,
    qty.trim() && `+${qty.trim()} new`,
  ].filter(Boolean);
  return (
    <details className="group rounded-xl border border-line">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-night">
            More details <span className="font-normal text-muted">(optional)</span>
          </span>
          <span className="block truncate text-[12px] text-muted">{filled.length ? filled.join(" · ") : "SKU, aisle, rack and quantity"}</span>
        </span>
        <span aria-hidden className="text-muted transition group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="space-y-3 border-t border-line p-3">
        <Labeled label="SKU / Barcode">
          <input value={sku} onChange={(e) => set.sku(e.target.value)} className={field} autoComplete="off" />
        </Labeled>
        <div className="grid grid-cols-2 gap-3">
          <Labeled label="Aisle">
            <input value={aisle} onChange={(e) => set.aisle(e.target.value)} placeholder="e.g. 3" className={field} autoComplete="off" />
          </Labeled>
          <Labeled label="Rack">
            <input value={rack} onChange={(e) => set.rack(e.target.value)} placeholder="e.g. B2" className={field} autoComplete="off" />
          </Labeled>
        </div>

        {batches.length > 0 && (
          <div>
            <span className="mb-1 block text-[13px] font-medium text-night/80">On hand ({stockOf({ batches })})</span>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {batches.map((b) => (
                <BatchRow key={b.id} batch={b} settings={settings} onBatch={onBatch} />
              ))}
            </ul>
          </div>
        )}

        {showNew ? (
          <Labeled label={batches.length ? "New stock: quantity" : "Quantity on shelf"}>
            <input inputMode="decimal" value={qty} onChange={(e) => set.qty(e.target.value)} placeholder="e.g. 12" className={field} />
          </Labeled>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="font-semibold text-leaf">
            + Add stock (new delivery)
          </button>
        )}
        <p className="text-[12px] text-muted">A quantity is counted with the expiry date above.</p>

        <Labeled label={`Low-stock warning at (default ${settings.lowStockDefault})`}>
          <input inputMode="decimal" value={lowAt} onChange={(e) => set.lowAt(e.target.value)} placeholder={String(settings.lowStockDefault)} className={field} />
        </Labeled>
      </div>
    </details>
  );
}

/** One batch: quantity and expiry, with recount and "remove expired". */
function BatchRow({
  batch,
  settings,
  onBatch,
}: {
  batch: StockBatch;
  settings: StockSettings;
  onBatch?: (batchId: string, qty: number, reason: "adjust" | "expired") => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [count, setCount] = useState(String(batch.qty));
  const [busy, setBusy] = useState(false);
  const level = expiryLevel(batch.expiry_date, settings);
  const run = async (q: number, reason: "adjust" | "expired") => {
    if (!onBatch) return;
    setBusy(true);
    if (await onBatch(batch.id, q, reason)) setEditing(false);
    setBusy(false);
  };
  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2">
      <span className="font-semibold text-night">{batch.qty}</span>
      <span className={`rounded px-1.5 py-0.5 text-[12px] font-medium ${EXPIRY_STYLE[level]}`}>
        {level === "expired" ? "Expired " : "Exp "}
        {dateText(batch.expiry_date)}
      </span>
      {onBatch && !editing && (
        <span className="ml-auto flex gap-3 text-[13px]">
          <button type="button" className="text-leaf" onClick={() => setEditing(true)}>
            Recount
          </button>
          {level === "expired" || level === "urgent" ? (
            <button type="button" disabled={busy} className="font-semibold text-chilli" onClick={() => run(0, "expired")}>
              Removed from shelf
            </button>
          ) : null}
        </span>
      )}
      {editing && (
        <span className="ml-auto flex items-center gap-2">
          <input
            aria-label="Quantity left"
            inputMode="decimal"
            value={count}
            onChange={(e) => setCount(e.target.value)}
            className="h-9 w-20 rounded-lg border border-line px-2"
          />
          <button
            type="button"
            disabled={busy || !(parseFloat(count) >= 0)}
            className="h-9 rounded-lg bg-leaf px-3 font-semibold text-white disabled:opacity-40"
            onClick={() => run(parseFloat(count), "adjust")}
          >
            Save
          </button>
          <button type="button" className="h-9 px-1 text-muted" onClick={() => setEditing(false)}>
            ✕
          </button>
        </span>
      )}
    </li>
  );
}

function SearchIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}
