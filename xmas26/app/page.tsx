import BookingWizard from "@/components/BookingWizard";
import { formatCents, formatEventDate, formatTimeSlot, xmasEvent } from "@/data/xmas-event";

// Text banner until the hero photo arrives; swap for an <Image> like
// onam26/app/page.tsx once public/images/ has it.
export default function Page() {
  const prices = xmasEvent.packagePrices;
  return (
    <main>
      <header className="bg-banana-dark px-4 py-12 text-center text-cream">
        <p lang="ml" className="text-lg text-turmeric">ഈ ക്രിസ്തുമസ് കായലിനൊപ്പം</p>
        <h1 className="mt-2 font-semibold text-4xl sm:text-5xl">Christmas Specials 2026</h1>
        <p className="mx-auto mt-3 max-w-xl text-cream/85">
          Kerala Christmas feast packages for 2, 4 or 10 people, from{" "}
          {formatCents(prices[2].whatsapp_cash)}. Two menus to choose from.
        </p>
        <ul className="mx-auto mt-6 flex max-w-xl flex-wrap justify-center gap-2 text-sm font-semibold">
          <li className="rounded-full bg-chilli px-4 py-1.5">Pickup only</li>
          <li className="rounded-full bg-cream/15 px-4 py-1.5">
            {formatTimeSlot(xmasEvent.pickupWindow.open)} – {formatTimeSlot(xmasEvent.pickupWindow.close)}
          </li>
          <li className="rounded-full bg-turmeric px-4 py-1.5 text-ink">
            Book by {formatEventDate(xmasEvent.bookingCloses)}
          </li>
        </ul>
      </header>
      <BookingWizard />
    </main>
  );
}
