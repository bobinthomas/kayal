/**
 * Public menu + checkout config. Only available items are returned; prices
 * are display-only (submit-order recomputes them server-side).
 */
import { getSetting, HOME_DEFAULTS, json, WHATSAPP_DEFAULTS } from "./_util";

interface Env {
  DB: D1Database;
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const [cats, items, zones, delivery, whatsapp, tax, restaurant, home] = await Promise.all([
    env.DB.prepare(`SELECT id, name, blurb, section FROM categories ORDER BY sort`).all(),
    env.DB.prepare(
      `SELECT m.id, m.category_id, m.name, m.description, m.price_cents, m.tags_json, m.image_url, c.section,
              m.unit, m.weight_adjusted, m.pickup_only, m.available_days, m.cutoff, m.available
       FROM menu_items m JOIN categories c ON c.id = m.category_id
       -- Sold-out dishes are hidden; sold-out groceries stay listed as "Sold out".
       WHERE m.listed = 1 AND (m.available = 1 OR c.section = 'grocery') ORDER BY m.sort`,
    ).all<{ tags_json: string; weight_adjusted: number; pickup_only: number; available: number }>(),
    env.DB.prepare(
      `SELECT id, name, areas, fee_cents, free_over_cents, eta_minutes FROM zones WHERE active = 1 ORDER BY sort`,
    ).all(),
    getSetting(env.DB, "delivery", { pickupEnabled: true, deliveryEnabled: true }),
    getSetting(env.DB, "whatsapp", WHATSAPP_DEFAULTS),
    getSetting(env.DB, "tax", { rateBps: 0, inclusive: false }),
    getSetting(env.DB, "restaurant", { name: "Kayal Foods", phone: "" }),
    getSetting(env.DB, "home", HOME_DEFAULTS),
  ]);

  return json({
    ok: true,
    categories: cats.results,
    items: items.results.map(({ tags_json, weight_adjusted, pickup_only, available, ...i }) => ({
      ...i,
      sold_out: available !== 1,
      tags: JSON.parse(tags_json) as string[],
      weight_adjusted: weight_adjusted === 1,
      pickup_only: pickup_only === 1,
    })),
    zones: zones.results,
    delivery,
    whatsapp,
    tax,
    // Public subset only (the notification email stays private).
    restaurant: { name: restaurant.name, phone: restaurant.phone },
    home: { ...HOME_DEFAULTS, ...home },
  });
};
