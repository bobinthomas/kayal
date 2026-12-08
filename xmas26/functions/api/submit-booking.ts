/**
 * Cloudflare Pages Function: public Christmas Specials 2026 booking intake.
 * Spam defence: honeypot field ("website"), same pattern as the main
 * kayal.com.au site's functions/api/contact.ts.
 * Storage: inserts a 'pending' row into D1 (binding `DB`); the owner
 * reviews and confirms/declines from the /dashboard page.
 * Delivery: Resend (mail.kayal.com.au, verified domain) — one email to the
 * owner, one "request received" confirmation to the customer if they gave
 * an email.
 *
 * Environment variables (set in the Cloudflare Pages dashboard):
 *   DASHBOARD_PASSWORD   — required by list-bookings.ts / update-booking-status.ts, unused here
 *   RESEND_API_KEY        — required; Resend API key for mail.kayal.com.au
 *   XMAS_TO_EMAIL         — optional override; defaults to hello@kayal.com.au
 *   TURNSTILE_SECRET_KEY  — optional; enables Turnstile verification
 * D1 binding:
 *   DB — the kayal-xmas26-db database (see wrangler.toml / migrations/)
 */
import {
  bookingsOpen,
  computePriceCents,
  dishLines,
  formatCents,
  formatEventDate,
  formatSlotRange,
  isValidDateForOption,
  isValidTimeSlot,
  optionLabel,
  packageSizes,
  paymentMethodLabel,
  validateSelections,
  xmasEvent,
  type MenuOption,
  type PackageSize,
  type PaymentMethod,
} from "../../data/xmas-event";
import { sendMail } from "./_mail";

interface Env {
  DB: D1Database;
  RESEND_API_KEY: string;
  XMAS_TO_EMAIL?: string;
  TURNSTILE_SECRET_KEY?: string;
}

const TO_EMAIL_DEFAULT = "hello@kayal.com.au";

function json(data: object, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type BookingPayload = {
  website?: string;
  menuOption?: MenuOption;
  eventDate?: string;
  timeSlot?: string;
  packageSize?: PackageSize;
  selections?: unknown;
  paymentMethod?: PaymentMethod;
  name?: string;
  phone?: string;
  email?: string;
  notes?: string;
  receiptKey?: string;
  paymentReference?: string;
  "cf-turnstile-response"?: string;
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let payload: BookingPayload;
  try {
    payload = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid request body." }, 400);
  }

  // Honeypot: real users never fill this in.
  if (String(payload.website || "").trim() !== "") {
    return json({ ok: true, id: crypto.randomUUID() });
  }

  if (!bookingsOpen()) {
    return json(
      {
        ok: false,
        error: `Christmas bookings closed on ${formatEventDate(xmasEvent.bookingCloses)}. Please call us on ${xmasEvent.contact.phone.display}.`,
      },
      400,
    );
  }

  const menuOption = payload.menuOption;
  const eventDate = String(payload.eventDate || "").trim();
  const timeSlot = String(payload.timeSlot || "").trim();
  const packageSize = Number(payload.packageSize) as PackageSize;
  const paymentMethod = payload.paymentMethod;
  const name = String(payload.name || "").trim();
  const phone = String(payload.phone || "").trim();
  const email = String(payload.email || "").trim();
  const notes = String(payload.notes || "").trim();
  const receiptKey = String(payload.receiptKey || "").trim();
  const paymentReference = String(payload.paymentReference || "").trim();

  if (menuOption !== "option1" && menuOption !== "option2") {
    return json({ ok: false, error: "Please choose Option 1 or Option 2." }, 400);
  }
  if (!isValidDateForOption(menuOption, eventDate)) {
    return json({ ok: false, error: "That date isn't available for this menu." }, 400);
  }
  if (!isValidTimeSlot(timeSlot)) {
    return json({ ok: false, error: "Invalid pickup time." }, 400);
  }
  if (!packageSizes.includes(packageSize)) {
    return json({ ok: false, error: "Invalid package size." }, 400);
  }
  const selections = validateSelections(menuOption, payload.selections);
  if (!selections) {
    return json({ ok: false, error: "Please pick one dish from each line." }, 400);
  }
  if (paymentMethod !== "whatsapp_cash" && paymentMethod !== "card") {
    return json({ ok: false, error: "Invalid payment method." }, 400);
  }
  if (!name || !phone) {
    return json({ ok: false, error: "Name and phone are required." }, 400);
  }
  if (!receiptKey && !paymentReference) {
    return json(
      { ok: false, error: "Please upload a payment receipt or enter a reference number." },
      400,
    );
  }

  // Admin-managed availability blocks (see AvailabilityManager on /dashboard)
  // take precedence over the static date/slot lists checked above — this is
  // the authoritative check, since the client's copy of the block list may
  // be stale.
  const blocked = await env.DB.prepare(
    `SELECT 1 FROM availability_blocks
     WHERE menu_option = ? AND event_date = ? AND (time_slot = '' OR time_slot = ?)`,
  )
    .bind(menuOption, eventDate, timeSlot)
    .first();
  if (blocked) {
    return json({ ok: false, error: "That date/time is no longer available." }, 400);
  }

  // Optional Turnstile verification.
  if (env.TURNSTILE_SECRET_KEY) {
    const token = String(payload["cf-turnstile-response"] || "");
    if (!token) return json({ ok: false, error: "Verification required." }, 403);
    const verify = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: env.TURNSTILE_SECRET_KEY,
        response: token,
        remoteip: request.headers.get("CF-Connecting-IP"),
      }),
    });
    const outcome = (await verify.json()) as { success: boolean };
    if (!outcome.success) {
      return json({ ok: false, error: "Verification failed." }, 403);
    }
  }

  // Price is always recomputed server-side — never trust a client-sent price.
  const priceTotal = computePriceCents({ packageSize, paymentMethod });

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO bookings
      (id, created_at, updated_at, menu_option, event_date, time_slot, package_size, selections,
       payment_method, price_total, customer_name, customer_phone, customer_email, notes,
       receipt_key, payment_reference, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
  )
    .bind(
      id,
      now,
      now,
      menuOption,
      eventDate,
      timeSlot,
      packageSize,
      JSON.stringify(selections),
      paymentMethod,
      priceTotal,
      name,
      phone,
      email || null,
      notes || null,
      receiptKey || null,
      paymentReference || null,
    )
    .run();

  const summaryLines = [
    `Menu: ${optionLabel(menuOption)}`,
    `Pickup: ${formatEventDate(eventDate)}, ${formatSlotRange(timeSlot)}`,
    `Package: ${packageSize} people`,
    "Dishes:",
    ...dishLines(menuOption, packageSize, selections).map((line) => `  - ${line}`),
    `Price: ${paymentMethodLabel(paymentMethod)}`,
    `Total: ${formatCents(priceTotal)}`,
    `Name: ${name}`,
    `Phone: ${phone}`,
    email && `Email: ${email}`,
    notes && `Notes: ${notes}`,
    receiptKey && "Payment receipt: uploaded (view in dashboard)",
    paymentReference && `Payment reference: ${paymentReference}`,
  ].filter(Boolean) as string[];

  // Best-effort emails — booking is already saved regardless of delivery outcome.
  await sendMail(
    env.RESEND_API_KEY,
    env.XMAS_TO_EMAIL || TO_EMAIL_DEFAULT,
    "Kayal Foods",
    `New Christmas booking request — pending review (${formatEventDate(eventDate)})`,
    summaryLines,
    email ? { email, name } : undefined,
  ).catch(() => false);

  if (email) {
    await sendMail(
      env.RESEND_API_KEY,
      email,
      name,
      "We've received your Christmas Specials booking request",
      [
        `Hi ${name},`,
        "",
        "Thanks for your Christmas Specials booking request. We're now verifying your payment —",
        "we'll confirm by phone, WhatsApp or email shortly.",
        "",
        ...summaryLines,
        "",
        `Questions? Call us on ${xmasEvent.contact.phone.display}.`,
      ],
    ).catch(() => false);
  }

  return json({ ok: true, id });
};
