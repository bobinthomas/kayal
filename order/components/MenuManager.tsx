"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import PhotoPicker from "@/components/PhotoPicker";
import {
  categoryAction,
  categorySlug,
  fetchAdminMenu,
  importGroceries,
  menuAction,
  money,
  SECTION_LABEL,
  SECTION_PATH,
  type AdminCategory,
  type AdminMenuItem,
  type ImportSummary,
  type ItemInput,
  type Section,
} from "@/lib/api";
import { downloadText, GROCERY_COLUMNS, parseCsv, toCsv } from "@/lib/csv";
import { readSheet, toImportRows, type Parsed } from "@/lib/posImport";

type Act = (p: ReturnType<typeof menuAction>) => Promise<boolean>;

const SECTIONS: Section[] = ["menu", "grocery", "specials"];
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const DAY_LABEL: Record<(typeof DAYS)[number], string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
const input = "w-full rounded-xl border border-leaf/25 bg-white px-3 py-2";

export default function MenuManager() {
  const [cats, setCats] = useState<AdminCategory[]>([]);
  const [items, setItems] = useState<AdminMenuItem[]>([]);
  const [section, setSection] = useState<Section>("menu");
  const [pick, setPick] = useState("");
  const [query, setQuery] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetchAdminMenu();
    if (r.ok) {
      setCats(r.categories);
      setItems(r.items);
    } else setMsg(r.error);
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const act: Act = async (p) => {
    const r = await p;
    setMsg(r.ok ? null : r.error);
    await load();
    return r.ok;
  };

  const sectionCats = cats.filter((c) => c.section === section);
  const inSection = items.filter((i) => i.section === section);
  const q = query.trim().toLowerCase();
  const matches = (i: AdminMenuItem) => !q || i.name.toLowerCase().includes(q) || (i.sku ?? "").toLowerCase().includes(q);
  const listed = inSection.filter((i) => i.listed && matches(i));
  // Catalog dishes come from the main site and are picked below; items added
  // here that are hidden get their own list so they can be shown again.
  const catalogHidden = inSection.filter((i) => !i.listed && !i.id.startsWith("custom-"));
  const ownHidden = inSection.filter((i) => !i.listed && i.id.startsWith("custom-") && matches(i));
  const picked = items.find((i) => i.id === pick);
  const missingPhotos = listed.filter((i) => !i.image_url).length;
  const catName = (id: string) => cats.find((c) => c.id === id)?.name ?? "";

  return (
    <div className="mt-6 space-y-8 pb-12 text-sm">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Section">
        {SECTIONS.map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={section === s}
            onClick={() => {
              setSection(s);
              setPick("");
              setQuery("");
            }}
            className={`rounded-full px-4 py-2 font-semibold ${section === s ? "bg-leaf text-cream" : "border border-leaf/25 text-leaf"}`}
          >
            {SECTION_LABEL[s]} ({items.filter((i) => i.section === s && i.listed).length})
          </button>
        ))}
      </div>

      <p className="flex flex-wrap items-center gap-2 text-ink/60">
        Customers&apos; link to {SECTION_LABEL[section]}:
        <CopyLink section={section} label="Copy section link" />
      </p>

      {msg && <p className="font-medium text-chilli">{msg}</p>}

      <Categories section={section} cats={sectionCats} items={items} onChange={async (p) => {
        const r = await p;
        setMsg(r.ok ? null : r.error);
        await load();
        return r.ok;
      }} />

      {catalogHidden.length > 0 && (
        <section className="rounded-2xl border border-leaf/15 bg-white p-4">
          <h2 className="font-semibold text-leaf">Add an item from the catalog</h2>
          <div className="mt-3 flex gap-2">
            <select value={pick} onChange={(e) => setPick(e.target.value)} className={input}>
              <option value="">Select a dish… ({catalogHidden.length} not shown)</option>
              {sectionCats.map((c) => {
                const group = catalogHidden.filter((i) => i.category_id === c.id);
                if (!group.length) return null;
                return (
                  <optgroup key={c.id} label={c.name}>
                    {group.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} — {money(i.price_cents)}
                        {i.image_url ? "" : " (no photo)"}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
            <button
              disabled={!pick}
              onClick={async () => {
                if (await act(menuAction({ action: "list", id: pick }))) setPick("");
              }}
              className="rounded-full bg-leaf px-5 font-semibold text-cream disabled:opacity-50"
            >
              Add
            </button>
          </div>
          {picked && (
            <div className="mt-3 rounded-xl bg-cream p-3">
              <PhotoPicker
                url={picked.image_url}
                hint={picked.image_url ? "This dish has a photo." : "This dish has no photo yet — add one before showing it (optional)."}
                onChange={(url) => act(menuAction({ action: "image", id: picked.id, imageUrl: url ?? "" }))}
              />
            </div>
          )}
        </section>
      )}

      {section === "grocery" && <GrocerySpreadsheet items={inSection} catName={catName} onImported={load} />}

      <details className="rounded-2xl border border-leaf/15 bg-white p-4">
        <summary className="cursor-pointer font-semibold text-leaf">
          {section === "grocery" ? "Add a grocery item" : section === "specials" ? "Add a special" : "Add a dish"}
        </summary>
        {sectionCats.length === 0 ? (
          <p className="mt-3 text-ink/60">Add a category for this section first (above).</p>
        ) : (
          <ItemForm key={section} section={section} cats={sectionCats} submitLabel="Add" onSubmit={(v) => act(menuAction({ action: "create", ...v }))} />
        )}
      </details>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-leaf">
            Shown on the {SECTION_LABEL[section].toLowerCase()} ({listed.length})
          </h2>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={section === "grocery" ? "Search name or SKU" : "Search"}
            className="w-56 rounded-full border border-leaf/25 bg-white px-4 py-1.5"
          />
        </div>
        {missingPhotos > 0 && (
          <p className="mt-1 text-ink/60">
            {`${missingPhotos} ${missingPhotos === 1 ? "item has" : "items have"} no photo — tap "Add photo" to upload one.`}
          </p>
        )}
        {listed.length === 0 && <p className="mt-2 text-ink/60">Nothing shown here yet.</p>}
        {sectionCats.map((c) => {
          const group = listed.filter((i) => i.category_id === c.id);
          if (!group.length) return null;
          return (
            <div key={c.id} className="mt-4">
              <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-ink/50">
                {c.name} ({group.length})
              </h3>
              <ul className="divide-y divide-leaf/10 rounded-2xl border border-leaf/15 bg-white">
                {group.map((i) => (
                  <ItemRow key={i.id} item={i} cats={sectionCats} act={act} />
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      {ownHidden.length > 0 && (
        <section>
          <h2 className="font-semibold text-leaf">Hidden ({ownHidden.length})</h2>
          <p className="mt-1 text-ink/60">Added here but not shown to customers.</p>
          <ul className="mt-3 divide-y divide-leaf/10 rounded-2xl border border-leaf/15 bg-white">
            {ownHidden.map((i) => (
              <ItemRow key={i.id} item={i} cats={sectionCats} act={act} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Categories({
  section,
  cats,
  items,
  onChange,
}: {
  section: Section;
  cats: AdminCategory[];
  items: AdminMenuItem[];
  onChange: (p: ReturnType<typeof categoryAction>) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [blurb, setBlurb] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <details className="rounded-2xl border border-leaf/15 bg-white p-4">
      <summary className="cursor-pointer font-semibold text-leaf">
        Categories in {SECTION_LABEL[section]} ({cats.length})
      </summary>
      <ul className="mt-3 divide-y divide-leaf/10">
        {cats.map((c) =>
          editing === c.id ? (
            <CategoryEdit key={c.id} cat={c} onCancel={() => setEditing(null)} onSave={async (v) => {
              if (await onChange(categoryAction({ action: "category-update", id: c.id, ...v }))) setEditing(null);
            }} />
          ) : (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="font-medium">{c.name}</span>
                <span className="ml-2 text-ink/50">{items.filter((i) => i.category_id === c.id && i.listed).length} shown</span>
                {c.blurb && <span className="block truncate text-ink/60">{c.blurb}</span>}
              </span>
              <span className="flex shrink-0 gap-2">
                <CopyLink section={section} categoryName={c.name} />
                <button className="rounded-full border px-3 py-1" onClick={() => setEditing(c.id)}>
                  Edit
                </button>
              </span>
            </li>
          ),
        )}
      </ul>
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await onChange(categoryAction({ action: "category-create", name, blurb, section }))) {
            setName("");
            setBlurb("");
          }
        }}
      >
        <input required placeholder="New category name" value={name} onChange={(e) => setName(e.target.value)} className={`${input} sm:w-56`} />
        <input placeholder="Short description (optional)" value={blurb} onChange={(e) => setBlurb(e.target.value)} className={`${input} sm:flex-1`} />
        <button type="submit" className="rounded-full bg-leaf px-5 py-2 font-semibold text-cream">
          Add category
        </button>
      </form>
    </details>
  );
}

function CategoryEdit({
  cat,
  onSave,
  onCancel,
}: {
  cat: AdminCategory;
  onSave: (v: { name: string; blurb: string; section: Section }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(cat.name);
  const [blurb, setBlurb] = useState(cat.blurb ?? "");
  const [section, setSection] = useState<Section>(cat.section);
  return (
    <li className="space-y-2 py-2">
      <input value={name} onChange={(e) => setName(e.target.value)} className={input} />
      <input value={blurb} onChange={(e) => setBlurb(e.target.value)} placeholder="Short description (optional)" className={input} />
      <label className="flex items-center gap-2">
        Section
        <select value={section} onChange={(e) => setSection(e.target.value as Section)} className="rounded-xl border border-leaf/25 px-3 py-2">
          {SECTIONS.map((s) => (
            <option key={s} value={s}>
              {SECTION_LABEL[s]}
            </option>
          ))}
        </select>
      </label>
      {section !== cat.section && <p className="text-ink/60">All items in this category move to {SECTION_LABEL[section]}.</p>}
      <div className="flex gap-2">
        <button className="rounded-full bg-leaf px-4 py-1.5 text-cream" onClick={() => onSave({ name, blurb, section })}>
          Save
        </button>
        <button className="rounded-full border px-4 py-1.5" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </li>
  );
}

/** Add / edit form; shows the grocery or specials fields for that section. */
function ItemForm({
  section,
  cats,
  item,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  section: Section;
  cats: AdminCategory[];
  item?: AdminMenuItem;
  submitLabel: string;
  onSubmit: (v: ItemInput) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [categoryId, setCategoryId] = useState(item?.category_id ?? cats[0]?.id ?? "");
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
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const priceCents = Math.round(parseFloat(price) * 100);
    if (!Number.isFinite(priceCents)) return setError("Enter the price as a number, e.g. 12.50.");
    setError(null);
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
    if (section === "grocery") Object.assign(v, { sku, unit, weightAdjusted: weighed });
    if (section === "specials") Object.assign(v, { pickupOnly, availableDays: days, cutoff: cutDay ? `${cutDay} ${cutTime}` : "" });
    const ok = await onSubmit(v);
    if (ok && !item) {
      setName("");
      setDesc("");
      setPrice("");
      setImage(null);
      setVeg(false);
      setSpicy(false);
      setSku("");
      setUnit("");
      setWeighed(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-3">
      <PhotoPicker url={image} hint="Photo (optional)" onChange={(url) => setImage(url)} />
      <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={input} aria-label="Category">
        {cats.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      <input required placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className={input} />
      <input placeholder="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} className={input} />
      <div className="flex flex-wrap gap-2">
        <input required placeholder="Price e.g. 12.50" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={`${input} sm:w-40`} />
        {section === "grocery" && (
          <>
            <input placeholder="Pack size e.g. 1 kg" value={unit} onChange={(e) => setUnit(e.target.value)} className={`${input} sm:w-40`} />
            <input placeholder="SKU (optional)" value={sku} onChange={(e) => setSku(e.target.value)} className={`${input} sm:w-40`} />
          </>
        )}
      </div>

      {section === "grocery" && (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={weighed} onChange={(e) => setWeighed(e.target.checked)} />
          Priced by weight — final price set after weighing
        </label>
      )}

      {section === "specials" && (
        <div className="space-y-2 rounded-xl bg-cream p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">Served on</span>
            {DAYS.map((d) => (
              <label key={d} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={days.includes(d)}
                  onChange={(e) => setDays((ds) => (e.target.checked ? [...ds, d] : ds.filter((x) => x !== d)))}
                />
                {DAY_LABEL[d]}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">Order by</span>
            <select value={cutDay} onChange={(e) => setCutDay(e.target.value)} className="rounded-xl border border-leaf/25 px-3 py-2">
              <option value="">No cut-off</option>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {DAY_LABEL[d]}
                </option>
              ))}
            </select>
            {cutDay && <input type="time" value={cutTime} onChange={(e) => setCutTime(e.target.value)} className="rounded-xl border border-leaf/25 px-3 py-2" />}
            {cutDay && <span className="text-ink/60">Sydney time, for that week&apos;s days</span>}
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={pickupOnly} onChange={(e) => setPickupOnly(e.target.checked)} />
            Pickup only
          </label>
        </div>
      )}

      {section !== "grocery" && (
        <div className="flex gap-4">
          <label>
            <input type="checkbox" checked={veg} onChange={(e) => setVeg(e.target.checked)} /> Veg
          </label>
          <label>
            <input type="checkbox" checked={spicy} onChange={(e) => setSpicy(e.target.checked)} /> Spicy
          </label>
        </div>
      )}
      {error && <p className="font-medium text-chilli">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="rounded-full bg-leaf px-6 py-2 font-semibold text-cream">
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="rounded-full border px-6 py-2" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function ItemRow({ item, cats, act }: { item: AdminMenuItem; cats: AdminCategory[]; act: Act }) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const own = item.id.startsWith("custom-");

  if (editing) {
    return (
      <li className="p-3">
        <ItemForm
          section={item.section}
          cats={cats}
          item={item}
          submitLabel="Save"
          onCancel={() => setEditing(false)}
          onSubmit={async (v) => {
            const ok = await act(menuAction({ action: "update", id: item.id, ...v }));
            if (ok) setEditing(false);
            return ok;
          }}
        />
      </li>
    );
  }

  const facts = [
    money(item.price_cents),
    item.unit,
    item.sku && `SKU ${item.sku}`,
    item.weight_adjusted ? "by weight" : null,
    item.available_days && `${item.available_days.split(",").map((d) => d[0].toUpperCase() + d.slice(1)).join(", ")}`,
    item.cutoff && `order by ${item.cutoff}`,
    item.pickup_only ? "pickup only" : null,
  ].filter(Boolean);

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-3">
      <div className="flex min-w-0 items-center gap-3">
        <PhotoPicker compact url={item.image_url} onChange={(url) => act(menuAction({ action: "image", id: item.id, imageUrl: url ?? "" }))} />
        <div className="min-w-0">
          <p className="font-medium">
            {item.name}
            {!item.available && <span className="ml-2 rounded bg-chilli/15 px-1.5 text-xs text-chilli">sold out</span>}
            {!item.listed && <span className="ml-2 rounded bg-ink/10 px-1.5 text-xs">hidden</span>}
          </p>
          <p className="text-ink/60">{facts.join(" · ")}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {item.listed ? (
          <button
            className={`rounded-full px-3 py-1 ${item.tags.includes("popular") ? "bg-leaf text-cream" : "border"}`}
            onClick={() => act(menuAction({ action: "popular", id: item.id, popular: !item.tags.includes("popular") }))}
          >
            {item.tags.includes("popular") ? "★ Popular" : "Mark popular"}
          </button>
        ) : (
          <button className="rounded-full bg-leaf px-3 py-1 text-cream" onClick={() => act(menuAction({ action: "list", id: item.id }))}>
            Show
          </button>
        )}
        <button className="rounded-full border px-3 py-1" onClick={() => act(menuAction({ action: "availability", id: item.id, available: !item.available }))}>
          {item.available ? "Mark sold out" : "Mark available"}
        </button>
        <button className="rounded-full border px-3 py-1" onClick={() => setEditing(true)}>
          Edit
        </button>
        {item.listed ? (
          <button className="rounded-full border px-3 py-1" onClick={() => act(menuAction({ action: "unlist", id: item.id }))}>
            Hide
          </button>
        ) : null}
        {own &&
          (confirmDelete ? (
            <button className="rounded-full bg-chilli px-3 py-1 text-white" onClick={() => act(menuAction({ action: "delete", id: item.id }))}>
              Delete for good?
            </button>
          ) : (
            <button className="rounded-full border border-chilli px-3 py-1 text-chilli" onClick={() => setConfirmDelete(true)}>
              Delete
            </button>
          ))}
      </div>
    </li>
  );
}

/** Template, export and import of the grocery list as a spreadsheet (CSV). */
function GrocerySpreadsheet({
  items,
  catName,
  onImported,
}: {
  items: AdminMenuItem[];
  catName: (id: string) => string;
  onImported: () => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<ImportSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const exportRows = useMemo(
    () =>
      items.map((i) => ({
        sku: i.sku ?? "",
        name: i.name,
        category: catName(i.category_id),
        price: (i.price_cents / 100).toFixed(2),
        unit: i.unit ?? "",
        weight_adjusted: i.weight_adjusted ? "yes" : "no",
        description: i.description ?? "",
        image_url: i.image_url ?? "",
        available: i.available ? "yes" : "no",
        shown: i.listed ? "yes" : "no",
      })),
    [items, catName],
  );
  const missingSku = items.filter((i) => !i.sku).length;

  async function onFile(file: File) {
    setDone(null);
    setError(null);
    setPreview(null);
    setBusy(true);
    let sheet: Record<string, string>[];
    try {
      sheet = /\.csv$/i.test(file.name) ? parseCsv(await file.text()) : await readSheet(file);
    } catch {
      setBusy(false);
      return setError("Couldn't read that file. Use the POS export (.xls / .xlsx) or a .csv.");
    }
    if (sheet.length === 0) {
      setBusy(false);
      return setError("That file has no rows.");
    }
    const parsed = toImportRows(sheet);
    if (parsed.format === "template") {
      const missing = ["sku", "name", "category", "price"].filter((c) => !(c in sheet[0]));
      if (missing.length) {
        setBusy(false);
        return setError(`Not a POS export, and missing template columns: ${missing.join(", ")}.`);
      }
    }
    setFileName(file.name);
    setParsed(parsed);
    const r = await importGroceries(parsed.rows, parsed.format, true);
    setBusy(false);
    if (r.ok) setPreview(r);
    else setError(r.error);
  }

  async function confirm() {
    if (!parsed) return;
    setBusy(true);
    const r = await importGroceries(parsed.rows, parsed.format, false);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setDone(`Imported ${fileName}: ${r.created} added, ${r.updated} updated.`);
    setParsed(null);
    setPreview(null);
    if (fileRef.current) fileRef.current.value = "";
    await onImported();
  }

  return (
    <section className="rounded-2xl border border-leaf/15 bg-white p-4">
      <h2 className="font-semibold text-leaf">Spreadsheet</h2>
      <p className="mt-1 text-ink/60">
        <strong className="text-ink">POS export:</strong> import the stock export (.xls) straight from the POS. New items come in with a tidied name and pack
        size (fix any typos here once); items already online only get their price and stock, and no stock means sold out. Items without a price wait
        under Hidden until they have one. Costs and stock values in the file are never sent.
      </p>
      <p className="mt-1 text-ink/60">
        <strong className="text-ink">Template:</strong> or use the dashboard template ({GROCERY_COLUMNS.join(", ")}), which updates everything for a
        known SKU.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          className="rounded-full border px-4 py-1.5"
          onClick={() =>
            downloadText(
              "kayal-groceries-template.csv",
              toCsv(GROCERY_COLUMNS, [
                { sku: "RICE-MATTA-5", name: "Matta rice", category: "Rice & grains", price: "18.99", unit: "5 kg", weight_adjusted: "no", available: "yes", shown: "yes" },
                { sku: "FISH-KING-1", name: "Kingfish steaks", category: "Fresh fish", price: "32.00", unit: "per kg", weight_adjusted: "yes", available: "yes", shown: "yes" },
              ]),
            )
          }
        >
          Download template
        </button>
        <button className="rounded-full border px-4 py-1.5" disabled={items.length === 0} onClick={() => downloadText("kayal-groceries.csv", toCsv(GROCERY_COLUMNS, exportRows))}>
          Export current list ({items.length})
        </button>
        <label className="cursor-pointer rounded-full bg-leaf px-4 py-1.5 font-semibold text-cream">
          Import file…
          <input ref={fileRef} type="file" accept=".xls,.xlsx,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </label>
      </div>
      {missingSku > 0 && (
        <p className="mt-2 text-ink/60">
          {missingSku} item{missingSku === 1 ? " has" : "s have"} no SKU — export, fill in the sku column and import to link them; otherwise an import adds them as new items.
        </p>
      )}
      {busy && <p className="mt-3 text-ink/60">Checking…</p>}
      {error && <p className="mt-3 font-medium text-chilli">{error}</p>}
      {done && <p className="mt-3 font-medium text-leaf">{done}</p>}
      {preview && (
        <div className="mt-3 rounded-xl bg-cream p-3">
          <p className="font-medium">
            {fileName} ({preview.format === "pos" ? "POS export" : "template"}): {preview.created} new, {preview.updated} to update
            {preview.newCategories.length > 0 && ` · new aisles: ${preview.newCategories.join(", ")}`}
          </p>
          {preview.format === "pos" && (
            <p className="mt-1 text-ink/70">
              {preview.hiddenNoPrice > 0 && `${preview.hiddenNoPrice} new without a price (will wait under Hidden). `}
              {preview.soldOut > 0 && `${preview.soldOut} out of stock (sold out). `}
              {parsed && parsed.skipped.length > 0 && `Skipped: ${parsed.skipped.join(", ")}.`}
            </p>
          )}
          {parsed?.format === "pos" && preview.created > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-ink/70">How names will look ({parsed.rows.length})</summary>
              <ul className="mt-1 max-h-60 overflow-auto rounded-lg bg-white p-2 text-xs">
                {parsed.rows.map((r) => (
                  <li key={r.sku} className="flex justify-between gap-3 py-0.5">
                    <span>
                      {r.name}
                      {r.unit && <span className="text-ink/50"> · {r.unit}</span>}
                    </span>
                    <span className="shrink-0 text-ink/50">
                      {r.category} · {r.price ? `$${r.price}` : "no price"}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {preview.errors.length > 0 ? (
            <>
              <p className="mt-2 font-medium text-chilli">Fix these rows and choose the file again — nothing was imported:</p>
              <ul className="mt-1 list-disc pl-5 text-chilli">
                {preview.errors.slice(0, 20).map((e) => (
                  <li key={e.row}>
                    Row {e.row}: {e.error}
                  </li>
                ))}
                {preview.errors.length > 20 && <li>…and {preview.errors.length - 20} more</li>}
              </ul>
            </>
          ) : (
            <button disabled={busy} onClick={confirm} className="mt-2 rounded-full bg-leaf px-5 py-1.5 font-semibold text-cream disabled:opacity-50">
              Import {preview.created + preview.updated} items
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Copies a storefront link (section, or a category's #anchor) for sharing in messages. */
function CopyLink({ section, categoryName, label = "Copy link" }: { section: Section; categoryName?: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const url = () => `${window.location.origin}${SECTION_PATH[section]}${categoryName ? `#${categorySlug(categoryName)}` : ""}`;
  return (
    <button
      type="button"
      className="rounded-full border px-3 py-1"
      title="Link to share in messages"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url());
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          window.prompt("Copy this link:", url());
        }
      }}
    >
      {copied ? "Copied ✓" : label}
    </button>
  );
}
