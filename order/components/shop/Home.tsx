"use client";

import Image from "next/image";
import { money, type MenuData, type MenuItem, type Section } from "@/lib/api";
import HeroLogo from "./HeroLogo";
import { categoryIcon, cutoffText, daysText, MaskIcon, SPECIALS_ICON, UiIcon } from "./menuKit";

type Tile = { section: Section; title: string; note: string; count: string; photo: string | null };

/**
 * Home: the Kayal Foods logo drawing itself over the kitchen's photo (dark at
 * the top, fading into the page), with a tile per section laid over it —
 * Weekend Specials, Restaurant Menu, Groceries. Sections with nothing on them
 * are left out. Photo, headline and text: dashboard → Settings → Home screen.
 */
export default function Home({
  menu,
  hasOrders,
  onSection,
  onOrders,
}: {
  menu: MenuData;
  hasOrders: boolean;
  onSection: (s: Section) => void;
  onOrders: () => void;
}) {
  const home = menu.home;
  const of = (s: Section) => menu.items.filter((i) => i.section === s);
  const photo = (items: MenuItem[]) =>
    items.find((i) => i.tags.includes("popular") && i.image_url)?.image_url ?? items.find((i) => i.image_url)?.image_url ?? null;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  const specials = of("specials");
  const dishes = of("menu");
  const groceries = of("grocery");
  // Specials share their days and cut-off in practice; describe the first one's.
  const sp = specials[0];
  const tiles: Tile[] = [
    ...(specials.length
      ? [{ section: "specials" as const, title: "Weekend Specials", note: cutoffText(sp.cutoff) || daysText(sp.available_days), count: plural(specials.length, "special", "specials"), photo: photo(specials) }]
      : []),
    ...(dishes.length ? [{ section: "menu" as const, title: "Restaurant Menu", note: "", count: plural(dishes.length, "dish", "dishes"), photo: photo(dishes) }] : []),
    ...(groceries.length ? [{ section: "grocery" as const, title: "Groceries", note: "", count: plural(groceries.length, "item", "items"), photo: photo(groceries) }] : []),
  ];

  const freeFrom = menu.zones.find((z) => z.free_over_cents > 0)?.free_over_cents;
  const facts = [
    menu.delivery.deliveryEnabled && menu.zones.length > 0 ? "Delivery across North West Sydney" : "",
    freeFrom ? `Free delivery over ${money(freeFrom).replace(".00", "")}` : "",
    menu.delivery.pickupEnabled ? "Pickup available" : "",
  ].filter(Boolean);

  return (
    <main className="min-h-dvh bg-k-bg pb-36 text-k-ink">
      {/* Hero: photo, dark at the top (for the logo), fading into the page */}
      <section className="relative isolate overflow-hidden">
        <Image src={home.imageUrl} alt="" fill priority sizes="100vw" className="-z-20 object-cover" />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10"
          style={{
            background:
              "linear-gradient(to bottom, rgba(10,14,12,0.94) 0%, rgba(10,14,12,0.82) 28%, rgba(10,14,12,0.45) 52%, rgba(249,249,255,0.55) 76%, var(--k-bg) 92%)",
          }}
        />

        <div className="mx-auto max-w-md px-4 pt-3 md:max-w-3xl">
          <p className="flex items-center justify-center gap-1 text-[11px] font-semibold tracking-[0.3px] text-white/75">
            <UiIcon name="pin" w={9.5} h={11.9} className="brightness-0 invert" />
            North West region
          </p>

          <HeroLogo className="mx-auto mt-6 w-[min(78%,400px)]" />

          <div className="mx-auto mt-4 max-w-sm text-center">
            <h1 className="text-[22px] font-bold leading-tight tracking-[-0.4px] text-white md:text-3xl">{home.headline}</h1>
            {home.text && <p className="mt-1.5 text-[13px] leading-[18px] text-white/80">{home.text}</p>}
          </div>

          {/* The three choices, laid over the faded lower part of the hero */}
          <ul className={`mt-8 grid gap-2.5 pb-4 ${tiles.length === 3 ? "grid-cols-3" : tiles.length === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
            {tiles.map((t) => {
              const icon = t.section === "specials" ? SPECIALS_ICON : t.section === "grocery" ? categoryIcon("sides-pickles") : categoryIcon("main-course-meat");
              return (
                <li key={t.section}>
                  <button
                    type="button"
                    onClick={() => onSection(t.section)}
                    className="group relative block aspect-[3/4] w-full overflow-hidden rounded-2xl bg-k-deep text-left shadow-[0_10px_24px_-10px_rgba(0,56,32,0.55)] transition active:scale-[0.98] md:aspect-[4/3]"
                  >
                    {t.photo ? (
                      <Image src={t.photo} alt="" fill sizes="(min-width: 768px) 260px, 34vw" className="object-cover transition duration-500 group-hover:scale-105" />
                    ) : (
                      <span className="absolute inset-0 grid place-items-center pb-10 text-k-mint">
                        <MaskIcon name={icon.name} w={icon.w * 2} h={icon.h * 2} />
                      </span>
                    )}
                    <span className="absolute inset-0 bg-gradient-to-t from-[rgba(0,30,17,0.92)] via-[rgba(0,30,17,0.35)] via-55% to-transparent" />
                    {t.note && (
                      <span className="absolute inset-x-1.5 top-1.5 truncate rounded-full bg-k-peach px-2 py-0.5 text-center text-[9px] font-bold leading-[13px] tracking-[0.3px] text-k-peach-ink">
                        {t.note}
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 p-2.5">
                      <span className="block text-[13px] font-bold leading-4 text-white md:text-base">{t.title}</span>
                      <span className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-k-mint">
                        {t.count}
                        <UiIcon name="chevron-right-light" w={4} h={6.5} />
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {tiles.length === 0 && <p className="mb-4 mt-8 rounded-xl bg-k-tint p-6 text-center text-k-text">Our menu is being updated — please check back soon.</p>}
        </div>
      </section>

      <div className="mx-auto max-w-md px-4 md:max-w-3xl">
        {facts.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-2 pt-2">
            {facts.map((f) => (
              <li key={f} className="rounded-full border border-k-outline/30 bg-white px-3 py-1.5 text-xs font-medium text-k-text">
                {f}
              </li>
            ))}
          </ul>
        )}

        {hasOrders && (
          <p className="mt-6 text-center text-sm text-k-text">
            Already ordered?{" "}
            <button type="button" onClick={onOrders} className="font-semibold text-k-green underline-offset-2 hover:underline">
              Track your order
            </button>
          </p>
        )}
      </div>
    </main>
  );
}
