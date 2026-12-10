import BookingWizard from "@/components/BookingWizard";
import { formatCents, formatEventDate, pickupWindowLabel, xmasEvent } from "@/data/xmas-event";

export default function Page() {
  const prices = xmasEvent.packagePrices;
  return (
    <main>
      <div className="bg-[#0d2b20]">
        {/* Static export with unoptimized images, so serve two sizes by hand. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/xmas-hero-2400.webp"
          srcSet="/images/xmas-hero-1200.webp 1200w, /images/xmas-hero-2400.webp 2400w"
          sizes="(min-width: 1600px) 1600px, 100vw"
          width={2400}
          height={614}
          alt="Merry Christmas and Happy New Year 2027 from Kayal Foods. Christmas lunch on 25, 26, 27 December and 1, 2, 3 January."
          fetchPriority="high"
          className="mx-auto h-auto w-full max-w-[1600px]"
        />
      </div>
      <header className="bg-banana-dark px-4 py-8 text-center text-cream">
        <h1 className="font-semibold text-3xl sm:text-4xl">Christmas Specials 2026</h1>
        <p className="mx-auto mt-2 max-w-xl text-cream/85">
          Kerala Christmas feast packages for 2, 4 or 10 people, from{" "}
          {formatCents(prices[2].whatsapp_cash)}. Two menus to choose from.
        </p>
        <ul className="mx-auto mt-5 flex max-w-xl flex-wrap justify-center gap-2 text-sm font-semibold">
          <li className="rounded-full bg-chilli px-4 py-1.5">Pickup only · {pickupWindowLabel()}</li>
          <li className="rounded-full bg-turmeric px-4 py-1.5 text-ink">
            Book by {formatEventDate(xmasEvent.bookingCloses)}
          </li>
        </ul>
      </header>
      <BookingWizard />
    </main>
  );
}
