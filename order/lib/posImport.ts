// Turns a grocery spreadsheet into import rows. Two layouts are accepted:
//  - the POS stock export (Stock Id, Description1, Category, Price1, StockQty…)
//  - the dashboard template (sku, name, category, price, unit…; see lib/csv.ts)
// Only the columns needed online are kept: POS costs, stock values and vendor
// codes never leave the browser.

export type ImportRow = Record<string, string>;
export type Parsed = { format: "pos" | "template"; rows: ImportRow[]; skipped: string[] };

/** Rows keyed by header (lower-cased, spaces → _), from .xls/.xlsx/.csv. */
export async function readSheet(file: File): Promise<Record<string, string>[]> {
  // Loaded on demand: only the dashboard ever pays for the spreadsheet reader.
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const sheet = book.Sheets[book.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: false });
  return raw.map((r) =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim().toLowerCase().replace(/\s+/g, "_"), String(v ?? "").trim()])),
  );
}

const SMALL = new Set(["and", "of", "with", "in", "&"]);
// Known POS spelling slips in category names.
const CATEGORY_FIXES: Record<string, string> = { coffe: "coffee", pwder: "powder" };

function titleCase(s: string, fixes: Record<string, string> = {}) {
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => {
      const word = fixes[w] ?? w;
      if (i > 0 && SMALL.has(word)) return word;
      // Brand codes without vowels stay upper case (MT, MD).
      if (/^[a-z]{2,3}$/.test(word) && !/[aeiouy]/.test(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

const UNITS: Record<string, string> = { g: "g", gm: "g", gms: "g", gram: "g", grams: "g", kg: "kg", kgs: "kg", ml: "ml", l: "L", ltr: "L", litre: "L" };

/**
 * "KAYAL MANGO PICKLE 400G" → { name: "Kayal Mango Pickle", unit: "400 g" }.
 * Handles "400GM", "250 GM", "1KG", "POWDER1KG". No size → unit "".
 */
export function tidyName(pos: string): { name: string; unit: string } {
  const m = /\s*(\d+(?:\.\d+)?)\s*(kgs?|gms?|grams?|g|ml|ltr|litre|l)\.?\s*$/i.exec(pos);
  const unit = m ? `${m[1]} ${UNITS[m[2].toLowerCase()]}` : "";
  const base = m ? pos.slice(0, m.index) : pos;
  return { name: titleCase(base.trim()), unit };
}

export const tidyCategory = (pos: string) => titleCase(pos, CATEGORY_FIXES);

const isPos = (headers: string[]) => headers.includes("stock_id") && headers.includes("description1");

/** Spreadsheet rows → import rows the server understands. */
export function toImportRows(sheet: Record<string, string>[]): Parsed {
  const headers = Object.keys(sheet[0] ?? {});
  if (!isPos(headers)) return { format: "template", rows: sheet, skipped: [] };

  const skipped: string[] = [];
  const rows: ImportRow[] = [];
  for (const r of sheet) {
    const desc = r.description1 ?? "";
    if (!r.stock_id || !desc) continue;
    // POS placeholders for weighed sales, not products.
    if (/^scale item$/i.test(desc)) {
      skipped.push(desc);
      continue;
    }
    const { name, unit } = tidyName(desc);
    rows.push({
      sku: r.stock_id,
      name,
      unit,
      category: tidyCategory(r.category || "Groceries"),
      price: (r.price1 ?? "").replace(/[$,\s]/g, ""),
      stock: r.stockqty ?? "",
    });
  }
  return { format: "pos", rows, skipped };
}
