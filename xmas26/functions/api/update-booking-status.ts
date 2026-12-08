/**
 * Cloudflare Pages Function: password-gated confirm/decline action for a
 * single booking, used by the /dashboard page's BookingsTable.
 * Auth: X-Dashboard-Password header compared against DASHBOARD_PASSWORD.
 * On status change, emails the customer (if they gave an email) that
 * their booking was confirmed or declined — best-effort, via Resend.
 */
import { checkDashboardAuth, type DashboardEnv } from "./_auth";
import { sendMail } from "./_mail";
import {
  dishLines,
  formatCents,
  formatEventDate,
  formatSlotRange,
  optionLabel,
  paymentMethodLabel,
  parseSelections,
  xmasEvent,
  type MenuOption,
  type PackageSize,
  type PaymentMethod,
} from "../../data/xmas-event";

interface Env extends DashboardEnv {
  DB: D1Database;
  RESEND_API_KEY: string;
}

type BookingRow = {
  id: string;
  menu_option: MenuOption;
  event_date: string;
  time_slot: string;
  package_size: PackageSize;
  selections: string;
  payment_method: PaymentMethod;
  price_total: number;
  customer_name: string;
  customer_email: string | null;
};

function json(data: object, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function bookingSummaryLines(row: BookingRow): string[] {
  return [
    `Menu: ${optionLabel(row.menu_option)}`,
    `Pickup: ${formatEventDate(row.event_date)}, ${formatSlotRange(row.time_slot)}`,
    `Package: ${row.package_size} people`,
    "Dishes:",
    ...dishLines(row.menu_option, row.package_size, parseSelections(row.selections)).map(
      (line) => `  - ${line}`,
    ),
    `Price: ${paymentMethodLabel(row.payment_method)}`,
    `Total: ${formatCents(row.price_total)}`,
  ];
}

async function notifyCustomer(
  apiKey: string,
  row: BookingRow,
  status: "confirmed" | "declined",
): Promise<void> {
  if (!row.customer_email) return;

  const summaryLines = bookingSummaryLines(row);

  if (status === "confirmed") {
    await sendMail(
      apiKey,
      row.customer_email,
      row.customer_name,
      "Your Christmas Specials booking is confirmed!",
      [
        `Hi ${row.customer_name},`,
        "",
        "Great news — your Christmas Specials booking has been confirmed. See you at pickup!",
        "",
        ...summaryLines,
        "",
        `Questions? Call us on ${xmasEvent.contact.phone.display}.`,
      ],
    ).catch(() => false);
  } else {
    await sendMail(
      apiKey,
      row.customer_email,
      row.customer_name,
      "About your Christmas Specials booking request",
      [
        `Hi ${row.customer_name},`,
        "",
        "Sorry — we're unable to accommodate your Christmas Specials booking request for the",
        "pickup below this time.",
        "",
        ...summaryLines,
        "",
        `Please call or WhatsApp us on ${xmasEvent.contact.phone.display} and we'll help find`,
        "another date/time that works, or answer any questions.",
        "",
        "Sorry for the inconvenience — we hope to see you at Kayal Foods soon.",
      ],
    ).catch(() => false);
  }
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!checkDashboardAuth(request, env)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  let body: { id?: string; status?: string };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid request body." }, 400);
  }

  const { id, status } = body;
  if (!id || (status !== "confirmed" && status !== "declined")) {
    return json({ ok: false, error: "Invalid id or status." }, 400);
  }

  const row = await env.DB.prepare(
    `UPDATE bookings SET status = ?, updated_at = ? WHERE id = ? RETURNING *`,
  )
    .bind(status, new Date().toISOString(), id)
    .first<BookingRow>();

  if (!row) {
    return json({ ok: false, error: "Booking not found." }, 404);
  }

  await notifyCustomer(env.RESEND_API_KEY, row, status);

  return json({ ok: true });
};
