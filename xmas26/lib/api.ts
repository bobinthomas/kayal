import type { MenuOption, PackageSize, PaymentMethod, Selections } from "@/data/xmas-event";

export const DASHBOARD_PASSWORD_KEY = "xmas-dashboard-password";

export type BookingSubmission = {
  website?: string; // honeypot
  menuOption: MenuOption;
  eventDate: string;
  timeSlot: string;
  packageSize: PackageSize;
  selections: Selections;
  paymentMethod: PaymentMethod;
  name: string;
  phone: string;
  email?: string;
  notes?: string;
  receiptKey?: string;
  paymentReference?: string;
};

// Shape of a row returned by /api/list-bookings — mirrors the D1 `bookings`
// table columns (snake_case), not the camelCase BookingSubmission payload.
export type Booking = {
  id: string;
  created_at: string;
  updated_at: string;
  menu_option: MenuOption;
  event_date: string;
  time_slot: string;
  package_size: PackageSize;
  selections: string; // JSON, see parseSelections()
  payment_method: PaymentMethod;
  price_total: number;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  notes: string | null;
  receipt_key: string | null;
  payment_reference: string | null;
  status: "pending" | "confirmed" | "declined";
};

export async function submitBooking(
  payload: BookingSubmission,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const res = await fetch("/api/submit-booking", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { ok: boolean; id?: string; error?: string };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || `HTTP ${res.status}` };
  }
  return { ok: true, id: data.id! };
}

export async function uploadReceipt(
  file: File,
): Promise<{ ok: true; key: string } | { ok: false; error: string }> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/upload-receipt", { method: "POST", body: form });
  const data = (await res.json()) as { ok: boolean; key?: string; error?: string };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || `HTTP ${res.status}` };
  }
  return { ok: true, key: data.key! };
}

function dashboardHeaders(): HeadersInit {
  const password =
    typeof window !== "undefined" ? sessionStorage.getItem(DASHBOARD_PASSWORD_KEY) || "" : "";
  return { "X-Dashboard-Password": password };
}

export async function fetchBookings(): Promise<
  { ok: true; bookings: Booking[] } | { ok: false; status: number }
> {
  const res = await fetch("/api/list-bookings", { headers: dashboardHeaders() });
  if (!res.ok) return { ok: false, status: res.status };
  const data = (await res.json()) as { ok: boolean; bookings: Booking[] };
  return { ok: true, bookings: data.bookings };
}

export async function updateBookingStatus(
  id: string,
  status: "confirmed" | "declined",
): Promise<boolean> {
  const res = await fetch("/api/update-booking-status", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...dashboardHeaders() },
    body: JSON.stringify({ id, status }),
  });
  return res.ok;
}

// Shape of a row returned by /api/list-events — mirrors the D1
// `analytics_events` table columns.
export type AnalyticsEvent = {
  id: string;
  created_at: string;
  session_id: string;
  event_name: string;
  step: string | null;
  detail: string | null;
};

export async function fetchEvents(): Promise<
  { ok: true; events: AnalyticsEvent[] } | { ok: false; status: number }
> {
  const res = await fetch("/api/list-events", { headers: dashboardHeaders() });
  if (!res.ok) return { ok: false, status: res.status };
  const data = (await res.json()) as { ok: boolean; events: AnalyticsEvent[] };
  return { ok: true, events: data.events };
}

// Shape of a row returned by /api/list-availability — mirrors the D1
// `availability_blocks` table columns. An empty time_slot means the whole
// date is closed for that menu option; a non-empty one closes just that
// pickup slot.
export type AvailabilityBlock = {
  id: string;
  menu_option: MenuOption;
  event_date: string;
  time_slot: string;
};

export async function fetchAvailability(): Promise<
  { ok: true; blocks: AvailabilityBlock[] } | { ok: false }
> {
  const res = await fetch("/api/list-availability");
  if (!res.ok) return { ok: false };
  const data = (await res.json()) as { ok: boolean; blocks: AvailabilityBlock[] };
  return { ok: true, blocks: data.blocks };
}

export async function blockAvailability(
  menuOption: MenuOption,
  eventDate: string,
  timeSlot?: string,
): Promise<boolean> {
  const res = await fetch("/api/block-availability", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...dashboardHeaders() },
    body: JSON.stringify({ menuOption, eventDate, timeSlot }),
  });
  return res.ok;
}

export async function unblockAvailability(id: string): Promise<boolean> {
  const res = await fetch("/api/unblock-availability", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...dashboardHeaders() },
    body: JSON.stringify({ id }),
  });
  return res.ok;
}

// Opens a booking's uploaded receipt in a new tab. Fetches it with the
// dashboard auth header (R2 files aren't public) and hands the browser a
// blob URL, since a plain <a href> can't carry a custom auth header.
export async function openReceipt(bookingId: string): Promise<boolean> {
  const res = await fetch(`/api/receipt?id=${encodeURIComponent(bookingId)}`, {
    headers: dashboardHeaders(),
  });
  if (!res.ok) return false;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
  return true;
}
