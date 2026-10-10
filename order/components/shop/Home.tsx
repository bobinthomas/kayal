"use client";

import Image from "next/image";
import { money, type MenuData, type MenuItem, type Section } from "@/lib/api";
import { categoryIcon, cutoffText, daysText, KayalLogo, MaskIcon, SPECIALS_ICON, UiIcon } from "./menuKit";

type Tile = { section: Section; title: string; text: string; count: string; photo: string | null };

/**
 * Home: the kitchen's welcome (dashboard → Settings → Home screen) and a tile
 * per storefront section — Weekend Specials, Restaurant Menu, Groceries.
 * Sections with nothing on them are left out.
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
  const photo = (items: MenuItem[]) => items.find((i) => i.tags.includes("popular") && i.image_url)?.image_url ?? items.find((i) => i.image_url)?.image_url ?? null;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  const specials = of("specials");
  const dishes = of("menu");
  const groceries = of("grocery");
  // Specials share days and cut-off in practice; describe the first one's.
  const sp = specials[0];
  const tiles: Tile[] = [
    ...(specials.length
      ? [
          {
            section: "specials" as const,
            title: "Weekend Specials",
            text: [daysText(sp.available_days), cutoffText(sp.cutoff)].filter(Boolean).join(" · ") || "Chef's specials, while they last",
            count: plural(specials.length, "special", "specials"),
            photo: photo(specials),
          },
        ]
      : []),
    ...(dishes.length
      ? [{ section: "menu" as const, title: "Restaurant Menu", text: "Kerala dishes cooked fresh to order", count: plural(dishes.length, "dish", "dishes"), photo: photo(dishes) }]
      : []),
    ...(groceries.length
      ? [{ section: "grocery" as const, title: "Groceries", text: "Add groceries to your order", count: plural(groceries.length, "item", "items"), photo: photo(groceries) }]
      : []),
  ];

  const freeFrom = menu.zones.find((z) => z.free_over_cents > 0)?.free_over_cents;
  const facts = [
    menu.delivery.deliveryEnabled && menu.zones.length > 0 ? "Delivery across North West Sydney" : "",
    freeFrom ? `Free delivery over ${money(freeFrom).replace(".00", "")}` : "",
    menu.delivery.pickupEnabled ? "Pickup available" : "",
  ].filter(Boolean);

  return (
    <main className="min-h-dvh bg-k-bg pb-36 text-k-ink">
      <div className="mx-auto max-w-md px-4 pt-2 md:max-w-3xl">
        <header className="flex items-center gap-2 py-1">
          <KayalLogo />
          <span className="h-4 w-[0.42px] bg-k-outline/40" aria-hidden="true" />
          <span className="flex items-center gap-1 text-xs font-bold tracking-[0.24px]">
            <UiIcon name="pin" w={11.333} h={14.167} />
            North West region
          </span>
        </header>

        {/* Welcome */}
        <section className="relative mt-3 overflow-hidden rounded-2xl bg-k-deep text-white">
          <Image src={home.imageUrl} alt="" fill priority sizes="(min-width: 768px) 768px, 100vw" className="object-cover opacity-60" />
          <div className="absolute inset-0 bg-gradient-to-t from-k-deep via-k-deep/60 to-transparent" />
          <div className="relative flex min-h-56 flex-col justify-end p-5">
            {home.badge && (
              <span className="w-fit rounded-full bg-k-peach px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.5px] text-k-peach-ink">{home.badge}</span>
            )}
            <h1 className="mt-2 text-2xl font-bold leading-tight tracking-[-0.5px]">{home.headline}</h1>
            {home.text && <p className="mt-1.5 text-[13px] leading-[18px] text-white/85">{home.text}</p>}
          </div>
        </section>

        <h2 className="mt-6 text-xl font-bold leading-7 tracking-[-0.3px]">What would you like?</h2>
        <ul className="mt-3 grid gap-3 md:grid-cols-3">
          {tiles.map((t) => {
            const icon = t.section === "specials" ? SPECIALS_ICON : t.section === "grocery" ? categoryIcon("sides-pickles") : categoryIcon("main-course-meat");
            return (
              <li key={t.section}>
                <button
                  type="button"
                  onClick={() => onSection(t.section)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-k-outline/20 bg-white p-3 text-left shadow-[0_2px_8px_-2px_rgba(17,24,39,0.06),0_1px_3px_0_rgba(15,81,50,0.04)] transition active:scale-[0.99] md:flex-col md:items-stretch"
                >
                  <span className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-k-tint md:aspect-[4/3] md:size-auto md:w-full">
                    {t.photo ? (
                      <Image src={t.photo} alt="" fill sizes="(min-width: 768px) 240px, 80px" className="object-cover" />
                    ) : (
                      <span className="grid size-full place-items-center text-k-green">
                        <MaskIcon name={icon.name} w={icon.w * 1.6} h={icon.h * 1.6} />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold leading-6 tracking-[-0.16px]">{t.title}</span>
                      <UiIcon name="chevron-right" w={5.55} h={9} />
                    </span>
                    <span className="block text-[13px] leading-[18px] text-k-text">{t.text}</span>
                    <span className="mt-1.5 inline-block rounded-full bg-k-tint px-2 py-0.5 text-[10px] font-semibold tracking-[0.4px] text-k-text">{t.count}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {tiles.length === 0 && <p className="mt-3 rounded-xl bg-k-tint p-6 text-center text-k-text">Our menu is being updated — please check back soon.</p>}

        {facts.length > 0 && (
          <ul className="mt-6 flex flex-wrap gap-2">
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
