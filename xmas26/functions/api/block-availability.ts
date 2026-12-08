/**
 * Cloudflare Pages Function: password-gated creation of an availability
 * block, used by the /dashboard page's AvailabilityManager. A block with
 * an empty timeSlot closes the whole date for that menu option; a
 * non-empty timeSlot closes just that pickup slot.
 * Auth: X-Dashboard-Password header compared against DASHBOARD_PASSWORD.
 */
import { checkDashboardAuth, type DashboardEnv } from "./_auth";
import { isValidDateForOption, isValidTimeSlot, type MenuOption } from "../../data/xmas-event";

interface Env extends DashboardEnv {
  DB: D1Database;
}

function json(data: object, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!checkDashboardAuth(request, env)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  let body: { menuOption?: MenuOption; eventDate?: string; timeSlot?: string };
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Invalid request body." }, 400);
  }

  const { menuOption, eventDate } = body;
  const timeSlot = String(body.timeSlot || "").trim();

  if (menuOption !== "option1" && menuOption !== "option2") {
    return json({ ok: false, error: "Invalid menu option." }, 400);
  }
  if (!eventDate || !isValidDateForOption(menuOption, eventDate)) {
    return json({ ok: false, error: "Invalid event date." }, 400);
  }
  if (timeSlot && !isValidTimeSlot(timeSlot)) {
    return json({ ok: false, error: "Invalid pickup time." }, 400);
  }

  const row = await env.DB.prepare(
    `INSERT INTO availability_blocks (id, created_at, menu_option, event_date, time_slot)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (menu_option, event_date, time_slot) DO UPDATE SET menu_option = menu_option
     RETURNING id`,
  )
    .bind(crypto.randomUUID(), new Date().toISOString(), menuOption, eventDate, timeSlot)
    .first<{ id: string }>();

  return json({ ok: true, id: row!.id });
};
