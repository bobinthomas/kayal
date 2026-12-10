import BookingWizard from "@/components/BookingWizard";

export default function Page() {
  return (
    <main>
      <h1 className="sr-only">Christmas Specials 2026 — Kayal Foods</h1>
      <div className="bg-[#0d2b20]">
        {/* Static export with unoptimized images, so serve two sizes by hand. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/xmas-hero-2400.webp"
          srcSet="/images/xmas-hero-1200.webp 1200w, /images/xmas-hero-2400.webp 2400w"
          sizes="(min-width: 1600px) 1600px, 100vw"
          width={2400}
          height={614}
          alt="Merry Christmas and Happy New Year 2027 from Kayal Foods. 25, 26, 27 December and 1, 2, 3 January. Only by booking; bookings close 20 December. Pickup between 11:30am and 2:30pm."
          fetchPriority="high"
          className="mx-auto h-auto w-full max-w-[1600px]"
        />
      </div>
      <BookingWizard />
    </main>
  );
}
