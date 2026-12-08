import {
  formatCents,
  formatQuantity,
  formatSlotRange,
  optionLabel,
  parseSelections,
  pickedDishes,
  xmasEvent,
  type Quantity,
} from "@/data/xmas-event";
import type { Booking } from "@/lib/api";

type DishTotal = { id: string; name: string; qty: Quantity; packages: number };

// Adds up every confirmed package's dishes for the day. Same dish in the same
// unit (e.g. Beef Cutlets in pcs) is one line, whichever menu it came from.
function dishTotals(bookings: Booking[]): DishTotal[] {
  const totals = new Map<string, DishTotal>();
  for (const b of bookings) {
    for (const d of pickedDishes(b.menu_option, b.package_size, parseSelections(b.selections))) {
      const key = `${d.choice.id}|${d.qty.unit}`;
      const t = totals.get(key) ?? { id: d.choice.id, name: d.choice.name, qty: { n: 0, unit: d.qty.unit }, packages: 0 };
      t.qty = { n: t.qty.n + d.qty.n, unit: t.qty.unit };
      t.packages += 1;
      totals.set(key, t);
    }
  }
  return [...totals.values()];
}

// Menu order, so the prep sheet reads like the flyer.
function dishOrder(): string[] {
  const ids: string[] = [];
  for (const option of Object.values(xmasEvent.options)) {
    for (const course of option.courses) {
      for (const choice of course.choices) if (!ids.includes(choice.id)) ids.push(choice.id);
    }
  }
  return ids;
}

function BookingRow({ booking }: { booking: Booking }) {
  const dishes = pickedDishes(booking.menu_option, booking.package_size, parseSelections(booking.selections))
    .filter((d) => d.course.choices.length > 1)
    .map((d) => d.choice.name);
  return (
    <li className="border-b border-ink/10 py-2 last:border-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-medium text-ink">{booking.customer_name}</span>
        <span className="text-ink/70">
          {optionLabel(booking.menu_option)} · {booking.package_size} people
          <span className="text-ink/40"> · {booking.customer_phone}</span>
          <span className="text-ink/40">
            {" "}
            · {booking.payment_method === "whatsapp_cash" ? "WhatsApp Special" : "Card"}
          </span>
        </span>
      </div>
      <p className="text-sm text-ink/80">{dishes.join(" · ")}</p>
      {booking.notes && <p className="text-sm italic text-chilli">Note: {booking.notes}</p>}
    </li>
  );
}

export default function KitchenDayView({ bookings }: { bookings: Booking[] }) {
  if (bookings.length === 0) {
    return <p className="text-ink/50">No confirmed bookings for this date yet.</p>;
  }

  const order = dishOrder();
  const totals = dishTotals(bookings).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));

  const slots = [...new Set(bookings.map((b) => b.time_slot))].sort();
  const people = bookings.reduce((sum, b) => sum + b.package_size, 0);
  const totalPrice = bookings.reduce((sum, b) => sum + b.price_total, 0);

  return (
    <div className="space-y-6">
      <p className="text-sm font-semibold text-ink/70">
        {bookings.length} confirmed {bookings.length === 1 ? "package" : "packages"} · {people} people · {formatCents(totalPrice)}
      </p>

      <div className="rounded-2xl border-2 border-leaf/25 bg-cream/40 p-5 print:rounded-none print:border-ink">
        <h3 className="font-semibold text-xl text-leaf print:text-ink">Dishes to prepare</h3>
        <table className="mt-3 w-full text-left text-sm">
          <tbody>
            {totals.map((t) => (
              <tr key={`${t.name}|${t.qty.unit}`} className="border-b border-ink/10 last:border-0">
                <td className="py-2 pr-4 font-medium text-ink">{t.name}</td>
                <td className="whitespace-nowrap py-2 pr-4 font-semibold text-clay print:text-ink">{formatQuantity(t.qty)}</td>
                <td className="whitespace-nowrap py-2 text-right text-ink/50">
                  {t.packages} {t.packages === 1 ? "package" : "packages"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {slots.map((slot) => {
        const slotBookings = bookings.filter((b) => b.time_slot === slot);
        return (
          <div
            key={slot}
            className="rounded-xl border border-leaf/15 bg-white p-4 print:break-inside-avoid print:rounded-none print:border-ink/30"
          >
            <div className="flex items-baseline justify-between">
              <h4 className="font-semibold text-leaf print:text-ink">Pickup {formatSlotRange(slot)}</h4>
              <p className="text-sm font-semibold text-clay print:text-ink">
                {slotBookings.length} {slotBookings.length === 1 ? "package" : "packages"} ·{" "}
                {slotBookings.reduce((s, b) => s + b.package_size, 0)} people
              </p>
            </div>
            <ul className="mt-3">
              {slotBookings.map((b) => (
                <BookingRow key={b.id} booking={b} />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
