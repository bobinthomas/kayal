import { formatEventDate } from "@/data/xmas-event";
import type { Booking } from "@/lib/api";

export default function SummaryCounts({ bookings }: { bookings: Booking[] }) {
  const byStatus = { pending: 0, confirmed: 0, declined: 0 };
  // Declined bookings aren't cooked, so they don't count towards a day's load.
  const byDate = new Map<string, { packages: number; people: number }>();

  for (const b of bookings) {
    byStatus[b.status]++;
    if (b.status === "declined") continue;
    const day = byDate.get(b.event_date) ?? { packages: 0, people: 0 };
    day.packages += 1;
    day.people += b.package_size;
    byDate.set(b.event_date, day);
  }

  const sortedDates = [...byDate.keys()].sort();

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="rounded-2xl border border-leaf/15 bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">By status</p>
        <div className="mt-2 flex gap-4 text-sm">
          <span className="font-semibold text-turmeric">{byStatus.pending} pending</span>
          <span className="font-semibold text-curryleaf">{byStatus.confirmed} confirmed</span>
          <span className="font-semibold text-chilli">{byStatus.declined} declined</span>
        </div>
      </div>
      <div className="rounded-2xl border border-leaf/15 bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">
          Packages by pickup date (pending + confirmed)
        </p>
        <div className="mt-2 space-y-1 text-sm">
          {sortedDates.length === 0 && <p className="text-ink/50">No bookings yet.</p>}
          {sortedDates.map((date) => {
            const day = byDate.get(date)!;
            return (
              <div key={date} className="flex justify-between">
                <span>{formatEventDate(date)}</span>
                <span className="font-semibold">
                  {day.packages} {day.packages === 1 ? "package" : "packages"} · {day.people} people
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
