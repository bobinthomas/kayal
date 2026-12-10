# Christmas Specials 2026 — xmas.kayal.com.au

Booking microsite for Kayal Foods' Christmas Specials 2026: pickup-only feast
packages for 2, 4 or 10 people, two menus (Option 1 / Option 2), one dish
picked per menu line. Copied from `onam26/` and adapted; same stack, same
dashboard/kitchen pattern, its own Cloudflare Pages project, D1 and R2.

`kayal.com.au/xmas26` (Option 1 poster) and `/xmas2026` (Option 2 poster)
redirect here via the main site's `public/_redirects`.

**Stack:** Next.js (App Router, static export) · TypeScript (strict) ·
Tailwind CSS v4 · Cloudflare Pages + Pages Functions · D1 · R2 · Resend.

## Editing content

Everything — menus, dishes, quantities per package, dates, pickup slots,
prices, booking close date, bank details — lives in `data/xmas-event.ts`.
The wizard, API validation, emails, dashboard and kitchen view all read it.

- **Rename or add a dish:** edit the course's `choices`. Keep `id`s stable
  once bookings exist (stored bookings reference them).
- **Fixed dish (no choice):** a course with a single choice is shown as
  "Included" and filled in automatically (Option 2's Kerala meals).
- **Quantities** use `{ n, unit }` so the kitchen view can add them up.

## Booking flow

```
option → date → package + price → dishes → contact → review → payment → done
```

- Dates are per option; past dates and admin-closed dates/slots are hidden.
- One pickup window for everyone, 11:30am–2:30pm (stored as `time_slot` 11:30).
- Price tiers: WhatsApp Members (cash) or Card / Non-WhatsApp; same for both
  menus. Always recomputed server-side.
- Payment: bank transfer, with a receipt upload or reference (one required).
- Bookings close at the end of `bookingCloses` (Sydney time), enforced in the
  wizard and in `submit-booking.ts`.

## Data model (D1 `kayal-xmas26-db`, binding `DB`)

See `migrations/0001_init.sql`. `bookings` stores `menu_option`,
`event_date`, `time_slot`, `package_size`, `selections` (JSON
`{courseId: choiceId}`), price tier, total (cents), contact, receipt/reference
and status (`pending` → `confirmed`/`declined`). `availability_blocks` closes a
whole date (empty `time_slot`) or one slot, per menu option.
`analytics_events` holds the cookie-free funnel beacons.

## Dashboard and kitchen

Both gated by `DASHBOARD_PASSWORD` (kept in `sessionStorage`).

- `/dashboard`: status and per-date counts, open/close each date per menu, bookings table with dishes and notes, confirm/decline (emails the
  customer), receipts, funnel.
- `/kitchen`: confirmed bookings for one day — total of each dish to prepare
  (e.g. "Duck Roast 3 × 500g"), then the day's orders. Printable.

## Environment

| Name | Required | Purpose |
|---|---|---|
| `DASHBOARD_PASSWORD` | Yes | Dashboard/kitchen and protected endpoints |
| `RESEND_API_KEY` | Yes | Emails from `mail.kayal.com.au` |
| `XMAS_TO_EMAIL` | No | Owner notification address (default `hello@kayal.com.au`) |
| `TURNSTILE_SECRET_KEY` | No | Turnstile check on `submit-booking.ts` |
| `DB` / `RECEIPTS` | Yes | D1 `kayal-xmas26-db` / R2 `kayal-xmas26-receipts` (`wrangler.toml`) |

## Develop

```bash
npm install
npm run build && npm run lint && npm run typecheck
```

Wrangler commands run from this folder pick up the main site's
`../wrangler.jsonc`; pass `--config wrangler.toml` to `d1` commands. `wrangler
pages dev` refuses `--config`, so for local testing copy `out/ functions/ data/
migrations/ wrangler.toml .dev.vars` to a folder outside the repo and run it
there.

## Deploy (direct upload, not Git-integrated)

```bash
npm run build
npx wrangler pages deploy out --project-name=kayal-xmas26 --branch=main
```

Custom domain `xmas.kayal.com.au`: CNAME at Bluehost to
`kayal-xmas26.pages.dev` (root zone isn't on Cloudflare), then add the domain
in the Pages project. CI (`.github/workflows/ci-xmas26.yml`) lints, typechecks
and builds on pushes touching `xmas26/**`; it does not deploy.
