import { formatEventDate, pickupWindowLabel } from "@/data/xmas-event";

// Shown on steps 2–6 so the single pickup window stays in front of the
// customer while they build the order. Payment (step 7) repeats it in full.
export default function PickupBanner({ eventDate }: { eventDate: string | null }) {
  return (
    <div
      role="note"
      className="mb-6 flex items-center gap-3 rounded-2xl border-2 border-chilli bg-chilli/10 px-4 py-3"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-8 w-8 shrink-0 text-chilli"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-chilli">
          Pickup only{eventDate ? ` · ${formatEventDate(eventDate)}` : ""}
        </p>
        <p className="text-xl font-bold leading-tight text-ink sm:text-2xl">
          {pickupWindowLabel()}
        </p>
      </div>
    </div>
  );
}
