"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Star, ChevronLeft, ChevronRight } from "lucide-react";
import { restaurant } from "@/data/restaurant";
import { hfHeroSlides, formatPrice } from "@/data/home-figma";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { track } from "@/lib/analytics";

const SLIDE_MS = 6000;

export default function HfHero() {
  const [active, setActive] = useState(0);
  const reduced = useReducedMotion();
  const count = hfHeroSlides.length;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (reduced) return;
    timerRef.current = setInterval(() => {
      setActive((i) => (i + 1) % count);
    }, SLIDE_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [reduced, count]);

  const goTo = (i: number) => setActive(((i % count) + count) % count);

  return (
    // A plain section, not HfReveal: the hero holds the LCP image, so it must be
    // visible in the server HTML instead of waiting for hydration.
    <section
      className="relative h-dvh max-h-[1000px] min-h-[480px] overflow-hidden bg-hf-ink"
      aria-roledescription="carousel"
      aria-label="Signature dishes"
    >
      {hfHeroSlides.map((slide, i) => (
        <div
          key={slide.id}
          className={`absolute inset-0 transition-opacity duration-700 ease-out ${
            i === active ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
          aria-hidden={i !== active}
          inert={i !== active}
          role="group"
          aria-roledescription="slide"
          aria-label={`${i + 1} of ${count}`}
        >
          {slide.theme === "dark" ? (
            <DarkSlide slide={slide} heading={i === 0} first={i === 0} />
          ) : (
            <LightSlide slide={slide} heading={i === 0} first={i === 0} />
          )}
        </div>
      ))}

      <div className="absolute inset-x-0 bottom-5 z-10 flex items-center justify-center gap-6 sm:bottom-6">
        <button
          type="button"
          aria-label="Previous slide"
          onClick={() => goTo(active - 1)}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-black/20 text-white backdrop-blur transition-colors hover:bg-black/40"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-2" role="tablist" aria-label="Choose slide">
          {hfHeroSlides.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={`Show ${slide.kind === "dish" ? slide.item.name : slide.heroWord}`}
              onClick={() => goTo(i)}
              className={`h-2 rounded-full transition-all ${
                i === active ? "w-6 bg-white" : "w-2 bg-white/40 hover:bg-white/60"
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          aria-label="Next slide"
          onClick={() => goTo(active + 1)}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-black/20 text-white backdrop-blur transition-colors hover:bg-black/40"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}

/**
 * The eyebrow line sits in every slide. Only the first slide renders it as the
 * page's single H1 (heading = true), with the same classes, so the design is
 * unchanged and the heading is not repeated per slide.
 */
function Eyebrow({ color, heading = false }: { color: string; heading?: boolean }) {
  const className = `text-xs font-bold uppercase tracking-[0.2em] ${color}`;
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1 text-hf-amber" aria-hidden="true">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star key={i} className="h-3 w-3 fill-current" />
        ))}
      </div>
      {heading ? (
        // TODO(bobin): confirm H1 wording
        <h1 className={className}>Kerala Restaurant in Moorebank, Sydney</h1>
      ) : (
        <p className={className}>Authentic Naadan Cooking · Moorebank</p>
      )}
    </div>
  );
}

function Ctas({
  dark,
  primary,
}: {
  dark: boolean;
  primary?: { label: string; href: string; external: boolean };
}) {
  const primaryClass = `inline-flex items-center rounded-full px-7 py-3 text-sm font-semibold transition-transform hover:scale-[1.03] ${
    dark ? "bg-white text-hf-ink" : "bg-hf-ink text-white"
  }`;
  return (
    <div className="flex flex-wrap items-center gap-4">
      {primary ? (
        primary.external ? (
          <a
            href={primary.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track("hero_link_tap", { placement: "hf_hero" })}
            className={primaryClass}
          >
            {primary.label}
          </a>
        ) : (
          <Link
            href={primary.href}
            onClick={() => track("hero_link_tap", { placement: "hf_hero" })}
            className={primaryClass}
          >
            {primary.label}
          </Link>
        )
      ) : (
        <Link
          href="/menu/"
          onClick={() => track("menu_view", { placement: "hf_hero" })}
          className={primaryClass}
        >
          Menu
        </Link>
      )}
      <a
        href={`tel:${restaurant.phone.tel}`}
        onClick={() => track("call_tap", { placement: "hf_hero" })}
        className="inline-flex h-[46px] items-center justify-center rounded-full bg-hf-green px-6 text-sm font-semibold text-white transition-transform hover:scale-[1.03]"
      >
        Book a table
      </a>
    </div>
  );
}

function heroPrimaryCta(
  slide: (typeof hfHeroSlides)[number],
): { label: string; href: string; external: boolean } | undefined {
  if (slide.kind !== "custom") return undefined;
  return { label: slide.linkLabel, href: slide.linkUrl, external: slide.linkUrl.startsWith("http") };
}

const HEADLINE_CLASS =
  "font-hf-display text-[clamp(3.25rem,8.5vw,7.5rem)] font-light leading-[0.88]";

function HeroHeadline({ heroWord, dark }: { heroWord: string; dark: boolean }) {
  return (
    <p className={`${HEADLINE_CLASS} ${dark ? "text-white" : "text-hf-ink"}`}>
      <span className="block">God&apos;s Own</span>
      <span className="block font-bold text-hf-green">{heroWord}</span>
    </p>
  );
}

/**
 * Slide 0 holds the LCP image, so it alone loads eagerly at high priority
 * (Next 16 recommends this over `preload`, which does not set fetchpriority).
 * Later slides start hidden and load lazily at low priority.
 */
function heroImageLoading(first: boolean) {
  return first
    ? { loading: "eager" as const, fetchPriority: "high" as const }
    : { loading: "lazy" as const, fetchPriority: "low" as const };
}

function heroSlideAlt(slide: (typeof hfHeroSlides)[number]): string {
  if (slide.kind === "dish" && slide.item) return `${slide.item.name} at Kayal Foods, Moorebank`;
  if (slide.kind === "custom") return slide.description;
  return "Kayal Foods, Moorebank";
}

function DarkSlide({
  slide,
  heading = false,
  first = false,
}: {
  slide: (typeof hfHeroSlides)[number];
  heading?: boolean;
  first?: boolean;
}) {
  const { heroWord, image } = slide;
  return (
    <div className="relative flex h-full items-center pb-16 pt-28 lg:pb-16 lg:pt-24">
      <div className="absolute inset-0">
        {image && (
          <Image
            src={image}
            alt={heroSlideAlt(slide)}
            fill
            {...heroImageLoading(first)}
            sizes="100vw"
            className="object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
      </div>

      <div className="relative mx-auto flex w-full max-w-[1280px] px-6 sm:px-10 lg:px-16">
        <div className="flex w-full max-w-[560px] flex-col gap-5">
          <Eyebrow color="text-hf-amber" heading={heading} />
          <HeroHeadline heroWord={heroWord} dark />
          <p className="max-w-md text-base leading-relaxed text-white/80">
            {slide.kind === "dish" ? (
              <>
                {slide.item.desc} {slide.item.price !== undefined && `${formatPrice(slide.item.price)}.`}
              </>
            ) : (
              slide.description
            )}
          </p>
          <Ctas dark primary={heroPrimaryCta(slide)} />
        </div>
      </div>
    </div>
  );
}

function LightSlide({
  slide,
  heading = false,
  first = false,
}: {
  slide: (typeof hfHeroSlides)[number];
  heading?: boolean;
  first?: boolean;
}) {
  const { heroWord, image: dishImage } = slide;
  return (
    <div className="flex h-full items-center bg-white pb-16 pt-28 lg:pb-16 lg:pt-24">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col-reverse items-center gap-8 px-6 sm:px-10 lg:flex-row lg:items-center lg:justify-between lg:px-16">
        <div className="flex w-full max-w-[560px] flex-col gap-5">
          <Eyebrow color="text-hf-amber" heading={heading} />
          <HeroHeadline heroWord={heroWord} dark={false} />
          <p className="max-w-md text-base leading-relaxed text-hf-body">
            {slide.kind === "dish" ? (
              <>
                {slide.item.desc} {slide.item.price !== undefined && `${formatPrice(slide.item.price)}.`}
              </>
            ) : (
              slide.description
            )}
          </p>
          <Ctas dark={false} primary={heroPrimaryCta(slide)} />
        </div>

        {dishImage && (
          <div className="relative h-[200px] w-full max-w-[320px] shrink-0 sm:h-[260px] lg:h-[360px] lg:w-[400px]">
            <Image
              src={dishImage}
              alt={slide.kind === "dish" ? slide.item.name : slide.heroWord}
              fill
              {...heroImageLoading(first)}
              sizes="(min-width: 1024px) 400px, 80vw"
              className="object-contain"
            />
          </div>
        )}
      </div>
    </div>
  );
}
