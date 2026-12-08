export const DASHBOARD_PASSWORD_KEY = "kayal-order-dashboard-password";

/** Storefront sections; each category belongs to one. */
export type Section = "menu" | "grocery" | "specials";
export const SECTION_LABEL: Record<Section, string> = { menu: "Restaurant menu", grocery: "Groceries", specials: "Weekend specials" };

export type Category = { id: string; name: string; blurb: string | null; section: Section };

/** Storefront path per section (see VIEW_PATH in components/Shop.tsx). */
export const SECTION_PATH: Record<Section, string> = { specials: "/specials/", menu: "/menu/", grocery: "/groceries/" };

/** A category's #anchor in shared links: "Fresh Fish & Seafood" -> "fresh-fish-seafood". */
export const categorySlug = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export type MenuItem = {
  id: string;
  category_id: string;
  section: Section;
  name: string;
  description: string | null;
  price_cents: number;
  tags: string[];
  image_url: string | null;
  /** Pack size, e.g. "1 kg" (groceries). */
  unit: string | null;
  /** Final price set after weighing (groceries). */
  weight_adjusted: boolean;
  pickup_only: boolean;
  /** Days served, e.g. "sat,sun"; null = any day (specials). */
  available_days: string | null;
  /** Last time to order for the week, e.g. "fri 18:00" (specials). */
  cutoff: string | null;
  /** Listed but out of stock (groceries only; sold-out dishes aren't sent). */
  sold_out: boolean;
};
export type Zone = {
  id: string;
  name: string;
  areas: string | null;
  fee_cents: number;
  free_over_cents: number;
  eta_minutes: number | null;
};

// Mirrors deliveryFee() in functions/api/_util.ts (server is authoritative).
export function deliveryFee(zone: Zone, subtotalCents: number): number {
  if (zone.free_over_cents > 0 && subtotalCents >= zone.free_over_cents) return 0;
  return zone.fee_cents;
}

export type WhatsAppSettings = { discountEnabled: boolean; discountPercent: number };

// Mirrors memberDiscount() in functions/api/_util.ts (server is authoritative).
export function memberDiscount(s: WhatsAppSettings, member: boolean, subtotalCents: number): number {
  if (!member || !s.discountEnabled || s.discountPercent <= 0) return 0;
  return Math.round((subtotalCents * Math.min(s.discountPercent, 50)) / 100);
}

// Mirrors normalizePhone() in functions/api/_util.ts.
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("61") ? `0${digits.slice(2)}` : digits;
}

// wa.me needs the international form without "+": 0400… -> 61400…
export function whatsappLink(phone: string, text: string): string {
  const local = normalizePhone(phone);
  const intl = local.startsWith("0") ? `61${local.slice(1)}` : local;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

export type MenuData = {
  categories: Category[];
  items: MenuItem[];
  zones: Zone[];
  delivery: { pickupEnabled: boolean; deliveryEnabled: boolean };
  whatsapp: WhatsAppSettings;
  tax: { rateBps: number; inclusive: boolean };
  restaurant: { name: string; phone: string };
  home: HomeScreen;
};

export type HomeScreen = { badge: string; headline: string; text: string; buttonLabel: string; imageUrl: string };

export type OrderItem = { id: string; name: string; qty: number; unit_cents: number; section?: Section };
export type Proof = {
  id?: string;
  order_id?: string;
  txn_ref: string | null;
  status: "pending" | "verified" | "rejected" | "clarify";
  admin_note: string | null;
  created_at: string;
  has_file: number;
};
export type PaymentInfo = {
  instructions: string;
  bank: { accountName: string; bsb: string; accountNumber: string };
  payid?: string;
};
export type OrderStatus =
  | "pending"
  | "confirmed"
  | "payment_received"
  | "payment_failed"
  | "ready"
  | "completed"
  | "declined";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Awaiting confirmation",
  confirmed: "Confirmed — awaiting payment",
  payment_received: "Payment verified — preparing",
  payment_failed: "Payment needs attention",
  ready: "Ready",
  completed: "Completed",
  declined: "Declined",
};

// Quantities can be fractional after a freshness adjustment (2 -> 2.2 kg).
export const lineTotal = (i: { qty: number; unit_cents: number }) => Math.round(i.unit_cents * i.qty);

/**
 * Grocery line? Menu items and new order lines carry their section; orders
 * from before sections fall back to the old rule (admin-created "custom-…"
 * items were groceries). Mirrors isGrocery() in functions/api/_util.ts.
 */
export const isGrocery = (i: { id: string; section?: string }) =>
  i.section ? i.section === "grocery" : i.id.startsWith("custom-");
export function bySection<T>(rows: T[], itemOf: (r: T) => { id: string; section?: string }): { foods: T[]; groceries: T[] } {
  return { foods: rows.filter((r) => !isGrocery(itemOf(r))), groceries: rows.filter((r) => isGrocery(itemOf(r))) };
}
export const qtyText = (q: number) => String(Math.round(q * 1000) / 1000);

/** Suburb name for customers, without the postcode ("Quakers Hill 2763" -> "Quakers Hill"). */
export const zoneName = (z: { name: string }) => z.name.replace(/\s+\d{4}$/, "");

/**
 * The delivery suburb for a typed address: zones are named "Suburb 2763", so
 * match on postcode, and on the suburb name where suburbs share a postcode.
 * Undefined when the postcode isn't one we list (the server then charges the
 * standard fee and the kitchen confirms the address).
 */
export function matchZone(zones: Zone[], address: string, postcode: string): Zone | undefined {
  const byPostcode = zones.filter((z) => z.name.endsWith(` ${postcode}`));
  const text = address.toLowerCase();
  return byPostcode.find((z) => text.includes(zoneName(z).toLowerCase())) ?? byPostcode[0];
}

export function money(cents: number): string {
  return `AU$${(cents / 100).toFixed(2)}`;
}

/** An item already using this name + pack size (admin create/update). */
export type DuplicateItem = { name: string; unit: string | null; category: string };

type Failure = {
  ok: false;
  error: string;
  /** Set when an item with the same name and pack size exists; resend with allowDuplicate to save anyway. */
  duplicate?: DuplicateItem;
  /** Set when a category with that name already exists in the section. */
  existingId?: string;
};
export type Result<T> = ({ ok: true } & T) | Failure;

async function parse<T>(res: Response): Promise<Result<T>> {
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; duplicate?: DuplicateItem; existingId?: string };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || `HTTP ${res.status}`, duplicate: data.duplicate, existingId: data.existingId };
  }
  return data as Result<T>;
}

export async function fetchMenu(): Promise<Result<MenuData>> {
  return parse(await fetch("/api/menu"));
}

export type OrderSubmission = {
  website?: string;
  idempotencyKey: string;
  name: string;
  phone: string;
  email?: string;
  fulfilment: "delivery" | "pickup";
  address?: string;
  zoneId?: string;
  notes?: string;
  whatsappMember: boolean;
  items: { id: string; qty: number }[];
};

export async function submitOrder(p: OrderSubmission): Promise<Result<{ id: string; token: string }>> {
  return parse(
    await fetch("/api/submit-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(p),
    }),
  );
}

export type OrderView = {
  id: string;
  created_at: string;
  customer_name: string;
  fulfilment: "delivery" | "pickup";
  address: string | null;
  items: OrderItem[];
  subtotal_cents: number;
  discount_cents: number;
  fee_cents: number;
  tax_cents: number;
  total_cents: number;
  status: OrderStatus;
  /** Set once the admin confirmed an adjusted order: what the customer first placed. */
  original_items: OrderItem[] | null;
  original_total_cents: number | null;
  adjustment_note: string | null;
};

export async function fetchOrder(
  id: string,
  token: string,
): Promise<Result<{ order: OrderView; proofs: Proof[]; payment: PaymentInfo }>> {
  return parse(
    await fetch(`/api/order-status?id=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`),
  );
}

export async function submitProof(
  orderId: string,
  token: string,
  file: File | null,
  txnRef: string,
): Promise<Result<object>> {
  const form = new FormData();
  form.append("orderId", orderId);
  form.append("token", token);
  if (file) form.append("file", file);
  if (txnRef) form.append("txnRef", txnRef);
  return parse(await fetch("/api/upload-receipt", { method: "POST", body: form }));
}

// ---- admin ----

function adminHeaders(): HeadersInit {
  const password =
    typeof window !== "undefined" ? sessionStorage.getItem(DASHBOARD_PASSWORD_KEY) || "" : "";
  return { "X-Dashboard-Password": password };
}

export type AdminOrder = {
  id: string;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  fulfilment: "delivery" | "pickup";
  address: string | null;
  zone_id: string | null;
  notes: string | null;
  items_json: string;
  subtotal_cents: number;
  discount_cents: number;
  fee_cents: number;
  tax_cents: number;
  total_cents: number;
  status: OrderStatus;
  whatsapp_member: number;
  whatsapp_added: number;
  original_items_json: string | null;
  original_total_cents: number | null;
  adjustment_note: string | null;
};

export async function fetchAdminOrders(): Promise<
  { ok: true; orders: AdminOrder[]; proofs: Proof[] } | { ok: false; status: number }
> {
  const res = await fetch("/api/list-orders", { headers: adminHeaders() });
  if (!res.ok) return { ok: false, status: res.status };
  const data = (await res.json()) as { orders: AdminOrder[]; proofs: Proof[] };
  return { ok: true, orders: data.orders, proofs: data.proofs };
}

async function adminPost(path: string, body: object): Promise<Result<object>> {
  return parse(
    await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...adminHeaders() },
      body: JSON.stringify(body),
    }),
  );
}

export const setOrderStatus = (id: string, status: OrderStatus) =>
  adminPost("/api/update-order-status", { id, status });

export const verifyPayment = (proofId: string, action: "verify" | "reject" | "clarify", note?: string) =>
  adminPost("/api/verify-payment", { proofId, action, note });

/** Confirm a new order and send the final invoice (optionally adjusted). */
export const confirmOrder = (
  id: string,
  changes?: { items: { id: string; qty: number; unit_cents: number }[]; feeCents: number; note: string },
) => adminPost("/api/confirm-order", { id, ...changes });

export const markWhatsAppAdded = (id: string, added = true) =>
  adminPost("/api/whatsapp-added", { id, added });

export type AdminMenuItem = {
  id: string;
  category_id: string;
  section: Section;
  name: string;
  description: string | null;
  price_cents: number;
  tags: string[];
  image_url: string | null;
  available: number;
  listed: number;
  sku: string | null;
  unit: string | null;
  weight_adjusted: number;
  pickup_only: number;
  available_days: string | null;
  cutoff: string | null;
  aisle: string | null;
  rack: string | null;
  low_stock_at: number | null;
  /** 1 = from the stock list, waiting for its aisle walk (hidden). */
  needs_setup: number;
  /** Batches with stock left, earliest expiry first. */
  batches: StockBatch[];
  /** Groceries: the item's own expiry date (used when it has no counted stock). */
  expiry_date: string | null;
  /** 1 = has counted stock (batches), even if now sold out. */
  tracked: number;
};
export type StockBatch = { id: string; qty: number; qty_received: number; expiry_date: string; received_at: string; note: string | null };
export type StockSettings = {
  urgentDays: number;
  soonDays: number;
  lowStockDefault: number;
  alertHour: number;
  /** Where the daily alert email goes; empty = the restaurant email. */
  alertEmails: string[];
  expiryAlerts: boolean;
  lowStockAlerts: boolean;
};
export const STOCK_DEFAULTS: StockSettings = {
  urgentDays: 7,
  soonDays: 30,
  lowStockDefault: 3,
  alertHour: 8,
  alertEmails: [],
  expiryAlerts: true,
  lowStockAlerts: true,
};
/** A delivery: how many, and when they expire (YYYY-MM-DD). */
export type StockIn = { qty: number; expiryDate: string; note?: string };

/** Today in Sydney, YYYY-MM-DD (expiry dates are shop days). */
export const shopToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
/** Whole days from today (Sydney) to a YYYY-MM-DD date; negative = past. */
export const daysUntil = (date: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${shopToday()}T00:00:00Z`)) / 86400000);
export type ExpiryLevel = "expired" | "urgent" | "soon" | "ok";
export function expiryLevel(date: string | null | undefined, s: StockSettings): ExpiryLevel {
  if (!date) return "ok";
  const d = daysUntil(date);
  return d < 0 ? "expired" : d <= s.urgentDays ? "urgent" : d <= s.soonDays ? "soon" : "ok";
}
/** "5 Dec 2026". */
export const dateText = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const stockOf = (i: { batches: StockBatch[] }) => Math.round(i.batches.reduce((s, b) => s + b.qty, 0) * 1000) / 1000;
/** "Aisle 3 · Rack B", or "" when not set. */
export const shelfText = (i: { aisle: string | null; rack: string | null }) =>
  [i.aisle && `Aisle ${i.aisle}`, i.rack && `Rack ${i.rack}`].filter(Boolean).join(" · ");
export type AdminCategory = { id: string; name: string; blurb: string | null; section: Section; sort: number };

/** Item fields the admin can set (create sends them all, update only changes). */
export type ItemInput = {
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
  lowStockAt?: number | null;
  /** Groceries: expiry date (YYYY-MM-DD), required. */
  expiryDate?: string;
  /** Groceries: optional counted stock to add with this save. */
  stock?: StockIn;
  /** Save even though an item with the same name and pack size exists. */
  allowDuplicate?: boolean;
};

export type ImportSummary = {
  dryRun: boolean;
  format: "pos" | "template";
  /** POS: new items without a price (imported hidden). */
  hiddenNoPrice: number;
  /** POS: items with no stock (sold out). */
  soldOut: number;
  created: number;
  updated: number;
  newCategories: string[];
  errors: { row: number; error: string }[];
};

export async function fetchAdminMenu(): Promise<
  Result<{ categories: AdminCategory[]; items: AdminMenuItem[]; stockSettings: StockSettings }>
> {
  return parse(await fetch("/api/admin-menu", { headers: adminHeaders() }));
}

export const menuAction = (
  body: {
    action: "list" | "unlist" | "availability" | "popular" | "image" | "create" | "update" | "delete" | "stock-add";
    id?: string;
    available?: boolean;
    popular?: boolean;
  } & ItemInput,
) => adminPost("/api/admin-menu", body);

export const categoryAction = (body: {
  action: "category-create" | "category-update";
  id?: string;
  name: string;
  blurb?: string;
  section: Section;
}) => adminPost("/api/admin-menu", body) as Promise<Result<{ id?: string }>>;

/** Set what's left in a batch (a recount, or 0 when expired stock is removed). */
export const setBatchQty = (batchId: string, qty: number, reason: "adjust" | "expired") =>
  adminPost("/api/admin-menu", { action: "stock-set", batchId, qty, reason });

export const importGroceries = (rows: Record<string, string>[], format: "pos" | "template", dryRun: boolean) =>
  adminPost("/api/admin-menu", { action: "import", rows, format, dryRun }) as Promise<Result<ImportSummary>>;

// ---- admin settings & delivery areas ----

export type Settings = {
  restaurant: { name: string; phone: string; email: string };
  payment: PaymentInfo;
  tax: { rateBps: number; inclusive: boolean };
  whatsapp: WhatsAppSettings;
  home: HomeScreen;
  delivery: { pickupEnabled: boolean; deliveryEnabled: boolean };
  stock: StockSettings;
};

export async function fetchSettings(): Promise<Result<{ settings: Settings }>> {
  return parse(await fetch("/api/admin-settings", { headers: adminHeaders() }));
}

export const saveSetting = <K extends keyof Settings>(key: K, value: Settings[K]) =>
  adminPost("/api/admin-settings", { key, value });

export type AdminZone = Zone & { active: number };

export async function fetchZones(): Promise<Result<{ zones: AdminZone[] }>> {
  return parse(await fetch("/api/admin-zones", { headers: adminHeaders() }));
}

export const zoneAction = (body: {
  action: "create" | "update" | "delete";
  id?: string;
  name?: string;
  areas?: string;
  feeCents?: number;
  freeOverCents?: number;
  etaMinutes?: number | null;
  active?: boolean;
}) => adminPost("/api/admin-zones", body);

// Opens a proof file in a new tab. Fetched with the auth header (R2 files
// aren't public), then handed to the browser as a blob URL.
export async function openReceipt(proofId: string): Promise<boolean> {
  const res = await fetch(`/api/receipt?proof=${encodeURIComponent(proofId)}`, {
    headers: adminHeaders(),
  });
  if (!res.ok) return false;
  const url = URL.createObjectURL(await res.blob());
  window.open(url, "_blank");
  return true;
}

// Phone photos are several MB; they're shrunk in the browser before upload,
// to a byte budget rather than just a size: the full photo stays under 20 KB
// and the small copy (product grids and lists) under 8 KB. Quality steps down
// first; if that isn't enough the photo gets smaller, never blurrier than ~50%.
// The server refuses anything over PHOTO_MAX_BYTES.
export const PHOTO_MAX_BYTES = 20_000;
const FULL = { side: 900, bytes: PHOTO_MAX_BYTES };
const SMALL = { side: 400, bytes: 8_000 };
const QUALITIES = [0.8, 0.7, 0.6, 0.5];
const MIN_SIDE = 160;
// Only at the smallest size: busy square photos can need these for the 8 KB copy.
const LAST_RESORT = [0.4, 0.3, 0.2];

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** WebP where the browser can encode it; Safari quietly hands back a PNG instead, so JPEG there. */
async function encodeSmall(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const webp = await encode(canvas, "image/webp", quality);
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await encode(canvas, "image/jpeg", quality);
  if (!jpeg) throw new Error("Couldn't process photo.");
  return jpeg;
}

async function shrink(bitmap: ImageBitmap, target: { side: number; bytes: number }): Promise<Blob> {
  let side = Math.min(target.side, Math.max(bitmap.width, bitmap.height));
  for (;;) {
    const scale = side / Math.max(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const q of QUALITIES) {
      const blob = await encodeSmall(canvas, q);
      if (blob.size <= target.bytes) return blob;
    }
    if (side <= MIN_SIDE) {
      for (const q of LAST_RESORT) {
        const blob = await encodeSmall(canvas, q);
        if (blob.size <= target.bytes) return blob;
      }
      throw new Error("Couldn't make the photo small enough.");
    }
    side = Math.max(MIN_SIDE, Math.round(side * 0.8));
  }
}

export async function uploadMenuImage(file: File): Promise<Result<{ url: string }>> {
  // Some phone cameras hand over an empty type; let the decoder decide.
  if (file.type && !file.type.startsWith("image/")) return { ok: false, error: "Choose a photo (JPG, PNG or WebP)." };
  let full: Blob;
  let small: Blob;
  try {
    // Turn the photo upright using its camera orientation.
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    full = await shrink(bitmap, FULL);
    small = await shrink(bitmap, SMALL);
    bitmap.close();
  } catch {
    return { ok: false, error: "Couldn't read that photo — try a JPG or PNG." };
  }
  const ext = (b: Blob) => (b.type === "image/webp" ? "webp" : "jpg");
  const form = new FormData();
  form.append("file", full, `photo.${ext(full)}`);
  form.append("small", small, `small.${ext(small)}`);
  return parse(await fetch("/api/admin-upload-image", { method: "POST", headers: adminHeaders(), body: form }));
}

/**
 * The small copy of an uploaded photo, for thumbnails and product grids.
 * Photos uploaded before small copies existed fall back to the full photo
 * on the server, so this is safe for every /api/menu-image/ URL.
 */
export function smallImage(url: string): string {
  return url.startsWith("/api/menu-image/") ? `${url}?size=small` : url;
}

// ---- insights & alerts ----

export type InsightItem = {
  id: string;
  name: string;
  unit: string | null;
  category: string;
  image_url: string | null;
  aisle: string | null;
  rack: string | null;
  price_cents: number;
};
/** batch_id, qty and value_cents are null for an item without counted stock (its own expiry date). */
export type ExpiringRow = InsightItem & { batch_id: string | null; qty: number | null; expiry_date: string; value_cents: number | null };
export type TopRow = {
  id: string;
  name: string;
  unit: string | null;
  section: Section;
  category: string;
  image_url: string | null;
  qty: number;
  revenue_cents: number;
  orders: number;
};
export type Insights = {
  today: string;
  days: number;
  settings: StockSettings;
  expiring: { expired: ExpiringRow[]; urgent: ExpiringRow[]; soon: ExpiringRow[] };
  stock: {
    tracked: number;
    groceries: number;
    toSetUp: number;
    valueCents: number;
    low: (InsightItem & { stock: number; level: number })[];
    out: (InsightItem & { stock: number })[];
    missing: (InsightItem & { missing: string[] })[];
  };
  sales: {
    revenue_cents: number;
    orders: number;
    average_cents: number;
    today: { revenue: number; orders: number };
    daily: { date: string; revenue_cents: number; orders: number }[];
    bySection: Record<string, number>;
    byCategory: { name: string; revenue_cents: number }[];
  };
  top: { byQty: TopRow[]; byRevenue: TopRow[] };
  notMoving: {
    d30: (InsightItem & { stock: number; last_sold: string | null; value_cents: number })[];
    d60: (InsightItem & { stock: number; last_sold: string | null; value_cents: number })[];
  };
};

export async function fetchInsights(days: number): Promise<Result<Insights>> {
  return parse(await fetch(`/api/admin-insights?days=${days}`, { headers: adminHeaders() }));
}

export type AlertLog = { channel: string; status: string; detail: string | null; created_at: string };
export async function fetchAlerts(): Promise<Result<{ whatsappReady: boolean; emailReady: boolean; emailTo: string[]; logs: AlertLog[] }>> {
  return parse(await fetch("/api/admin-alerts", { headers: adminHeaders() }));
}
export const alertAction = (action: "send" | "test") =>
  adminPost("/api/admin-alerts", { action }) as Promise<Result<{ sent?: boolean; message?: string; counts?: string }>>;
