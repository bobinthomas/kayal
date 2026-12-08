# Kayal online ordering (order.kayal.com.au)

Same stack as `onam26/`: Next.js 16 static export → Cloudflare **Pages** + Pages Functions, **D1** (orders/menu/settings), **R2** (payment receipts), **Resend** (email), password-gated dashboard. Manual bank-transfer payment with receipt/reference proof.

## Flow
Menu → checkout (`POST /api/submit-order`, prices recomputed server-side) → invoice email + `/order/?id=&t=` page → customer uploads receipt/reference (`/api/upload-receipt`) → `/dashboard`: confirm → verify/reject payment → ready → completed. Each step emails the customer.

Statuses: pending → confirmed → payment_received | payment_failed → ready → completed (declined from pending/confirmed/payment_failed). Rules live in `functions/api/_util.ts` (`TRANSITIONS`).

## Setup (once)
```
cd order && npm install
npx wrangler d1 create kayal-order-db          # paste database_id into wrangler.toml
npx wrangler r2 bucket create kayal-order-receipts
npm run seed:menu                              # regenerates migrations/0002_seed.sql from ../content/menu.json
npx wrangler d1 migrations apply DB --remote
npx wrangler pages project create kayal-order
npx wrangler pages secret put DASHBOARD_PASSWORD --project-name=kayal-order
npx wrangler pages secret put RESEND_API_KEY --project-name=kayal-order
# optional: ORDER_TO_EMAIL (overrides the email in Settings), TURNSTILE_SECRET_KEY
```
Then open `/dashboard` and, before taking orders:
- **Settings**: enter the real bank details (the seed has `REPLACE` placeholders), restaurant contact, and tax. Tax defaults to 10% added on top; tick "prices already include GST" if menu prices are GST-inclusive.
- **Delivery**: check the delivery areas (seeded: $10 fee, free from $60) and the delivery/pickup toggles.
- **Menu**: add the dishes to show.

## Deploy
```
npm run build && npx wrangler pages deploy out --project-name=kayal-order
```
DNS: CNAME `order.kayal.com.au` → `kayal-order.pages.dev` at Bluehost.

## Local testing
`wrangler pages dev` run inside this repo picks up the *root* site's wrangler config and `.dev.vars`. Copy `out/ functions/ migrations/ wrangler.toml .dev.vars` (with `DASHBOARD_PASSWORD=...`) to a folder outside the repo, run `wrangler d1 migrations apply DB --local`, then `wrangler pages dev out --d1 DB=<database_id> --r2 RECEIPTS`.

## Storefront design
Storefront follows the Figma "Kayal Foods" full-menu design (Plus Jakarta Sans, `k-*` palette tokens in `app/globals.css`, icons in `public/images/ui/`). Flow: welcome screen (once per session) → menu: logo + area picker + Delivery/Pickup toggle, Foods | Groceries switch, search + Filters sheet (veg / spicy / chef signature), sticky section chips with scroll-spy, "Today's Specials" strip (dishes tagged `popular`, else dishes with photos), one section per category (admin sort order, blurb as subtitle) with photo rows, dish labels derived from tags (`signature`, `popular`, `spicy`, `veg`), floating "Browse Menu" → Menu Categories sheet → My Cart (free-delivery meter, totals incl. GST) → Checkout → order page (progress tracker, copy buttons for bank details, receipt upload). Bottom tab bar: Order, Explore (focuses search), Orders (orders placed or opened on this device, with live status — `lib/recentOrders.ts`), Info (delivery areas/fees, pickup, payment, call button when a phone is set in Settings); a basket pill sits above it once the cart has items. Screens: `components/shop/` (shared menu pieces in `menuKit.tsx`); each pushes a `#cart`/`#checkout`/`#orders`/`#info` history entry so the phone back button works. Totals preview in `lib/totals.ts` (mirrors the server).

Dish photos: `menu_items.image_url`. In dashboard → Menu, every dish has a photo slot — "Add photo" when picking a catalog dish, on the custom-item form, and on each listed dish. Photos are shrunk in the browser (max 1200px WebP), uploaded by `/api/admin-upload-image` to the R2 bucket under `menu-images/`, and served publicly by `/api/menu-image/<uuid>.webp` (only that prefix and uuid-shaped names are reachable, so receipts in the same bucket stay private). `migrations/0004_menu_images.sql` seeds six catalog photos from `public/images/dishes/`. Dishes without a photo show their category emoji. Each upload also stores a small copy (max 480px) under `menu-images/small/`, served by `/api/menu-image/<name>?size=small` (falls back to the full photo for older uploads); grids and thumbnails use it via `smallImage()` in `lib/api.ts`. Safari can't encode WebP, so the browser falls back to JPEG. "Take photo" opens the phone's rear camera (`capture="environment"`); "Choose from gallery" opens the library.

Adding groceries (dashboard → Menu → Groceries): the Menu tab is laid out for a phone — Restaurant / Groceries / Specials tabs, search, category and "No photo only" filters, one card per item (tap the photo to change it, tap the name to edit, in-stock switch, ★ popular, ••• for hide/show/delete) and a floating "+ Add Item" button that opens the form in a bottom sheet. The form keeps the chosen category between adds and has "+ New category…" in the category list; its photo box uses one file input without `capture`, so phones offer both camera and gallery. Category names are unique within a section, ignoring case and spaces (checked in `admin-menu.ts`, backstopped by the index in `migrations/0007_unique_category_names.sql` — that migration fails if duplicates already exist; its header has the query to find them). Changing an item's category asks before moving it. Adding or saving an item with the same name and pack size as another item in the section asks first ("Add anyway" sends `allowDuplicate`). Category editing and the grocery spreadsheet (POS export / template import, export) are in Settings (`components/CatalogSettings.tsx`); the storefront copy-link buttons were removed.

## Home screen (dashboard → Settings → Home screen)
Badge, headline, text, button label and photo of the customer welcome screen are a `home` setting (defaults in `HOME_DEFAULTS`, `functions/api/_util.ts`), served with `/api/menu`. The quick facts (suburbs, free-delivery amount, pickup) come from live settings. Preview any time at `/?welcome`.

## Syncing the catalog from the main site
`npm run sync:catalog` (add `-- --show-all` to also show every dish) writes `scripts/out/catalog-sync.sql` from `../content/menu.json`, then:
```
npx wrangler d1 execute DB --remote --config ./wrangler.toml --file scripts/out/catalog-sync.sql
```
It adds new dishes and updates names/prices/categories, keeps photos, sold-out flags and (without `--show-all`) which dishes are shown, hides dishes removed from the main menu, and never touches custom items. Run wrangler with `--config ./wrangler.toml` from this folder — otherwise it can pick up the main site's config.

## Menu (dashboard → Menu tab)
The storefront shows only items the admin has added. The full catalog (seeded from `content/menu.json`) starts hidden; in Restaurant or Specials, "+ Add Item" offers "From the menu catalog" to show a dish, or the form to add a custom one (shown as soon as it's created). Catalog items can be edited, marked sold out or hidden; custom items can also be deleted (••• → Delete, tap twice). Orders for hidden or sold-out items are rejected server-side.

## Grocery stock (Menu → Groceries)
Migration `0008_stock.sql`. Each grocery item has an aisle, a rack, an optional low-stock level, and stock held in `stock_batches` (one per delivery, each with a required expiry date). Every change is logged in `stock_moves`. Groceries need an expiry date (migration `0009_item_expiry.sql`, `menu_items.expiry_date`), entered in the main form. SKU, aisle, rack, quantity and the low-stock level are optional, in a collapsed "More details (optional)" section at the end of the form; a quantity entered there becomes a batch dated by that expiry date. Items without counted stock use the item's own expiry date for the expiry badges, Insights and the daily alert (while on sale and not sold out). Items imported from the stock list (template column `needs_setup=yes`) stay hidden under View → "To complete" until they are saved with a price and an expiry date; then they go on sale. Untracked items (no batches) are never marked sold out by orders. Confirming an order takes stock from the batch that expires first (expired batches are used last); declining a confirmed order puts it back (`functions/api/_stock.ts`). When the last batch runs out, the item is marked sold out.

## Insights (dashboard → Insights tab)
`functions/api/admin-insights.ts` covers: expired / expiring stock (urgent and soon windows from Settings → Grocery stock), low and out-of-stock items, groceries missing stock, shelf or photo, sales for 7/30/90 days (daily revenue, restaurant vs groceries, top sellers, by category), items not moving for 30/60 days, and stock value. Sales are online orders with status confirmed, payment_received, ready or completed. Sales at the till are not included.

## Expiry alerts (WhatsApp via CallMeBot + email)
`functions/api/admin-alerts.ts` builds the daily list. Settings → Grocery stock & alerts has two switches, one for expiry alerts (expired and urgent stock) and one for low-stock alerts (items at or below their low-stock level, including sold out). It also sets where the email goes: up to 5 addresses, or the restaurant email when the list is empty. It sends the list by WhatsApp (CallMeBot: free and unofficial; it only messages the number that registered the key) and by email (Resend). Pages has no cron, so the Worker in `alerts-worker/` calls it every hour with `X-Cron-Token`. The endpoint sends only at the hour set in Settings (Sydney time) and at most once a day. Secrets:
- Pages: `CALLMEBOT_PHONE`, `CALLMEBOT_APIKEY` and `CRON_TOKEN`, each set with `npx wrangler pages secret put <NAME> --project-name=kayal-order`.
- Worker: `CRON_TOKEN`, set with `npx wrangler secret put CRON_TOKEN --config alerts-worker/wrangler.toml`.

Deploy the Worker with `npx wrangler deploy --config alerts-worker/wrangler.toml`. The Insights tab has buttons to send a test WhatsApp and to send today's alert now.

## Delivery (dashboard → Delivery tab)
Each area has a name, the suburbs/postcodes it covers (admin reference), a fee, a free-delivery threshold (fee waived when the subtotal reaches it; 0 = never free), an optional time estimate, and a show/hide toggle. Fee logic: `deliveryFee()` in `functions/api/_util.ts` (server, authoritative) mirrored in `lib/api.ts` for the checkout preview. Delivery and pickup can each be switched off here.

## Settings (dashboard → Settings tab)
Restaurant (name, phone, notification email), payment details (instructions, account name, BSB, account number, PayID — shown on invoices and the order page) and tax. `functions/api/admin-settings.ts` only accepts these keys and rebuilds each value field by field.

## WhatsApp group
Checkout has an "I'm in the Kayal WhatsApp group" checkbox (self-declared, not verified — WhatsApp has no API for ordinary groups). Customers who don't tick it are flagged in the Orders tab; add them in the WhatsApp app, then press "I've added them" (`/api/whatsapp-added`), which clears the flag on every order from that number (phones compared via `normalizePhone()`). The new-order email to the owner also says whether to add them. Optional member discount on food: Settings → WhatsApp group member pricing (off by default, 0–50%); it's applied before delivery and tax, and the free-delivery threshold uses the pre-discount subtotal. Columns added in `migrations/0003_whatsapp.sql`.

## Not yet built (see plan)
Configurable states, notification templates, SLAs, reports, SMS/WhatsApp API, ADMIN_RATE_LIMITER (code supports the binding; Pages config for it not wired).
