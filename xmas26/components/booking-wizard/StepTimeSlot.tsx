import { formatSlotRange, xmasEvent, type MenuOption } from "@/data/xmas-event";

export default function StepTimeSlot({
  menuOption,
  eventDate,
  timeSlot,
  blocked,
  onSelect,
}: {
  menuOption: MenuOption;
  eventDate: string;
  timeSlot: string | null;
  blocked: Set<string>;
  onSelect: (timeSlot: string) => void;
}) {
  const slots = xmasEvent.pickupTimeSlots.filter(
    (slot) => !blocked.has(`${menuOption}|${eventDate}|${slot}`),
  );

  return (
    <div>
      <h2 className="font-semibold text-2xl text-leaf">When will you pick up?</h2>
      <p className="mt-1 text-ink/70">Choose a one-hour pickup window.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {slots.map((slot) => (
          <button
            key={slot}
            type="button"
            onClick={() => onSelect(slot)}
            className={`step-card rounded-xl border-2 px-4 py-4 text-center font-semibold hover:border-leaf ${
              timeSlot === slot ? "border-leaf bg-leaf/10 text-leaf" : "border-leaf/20 bg-white text-leaf"
            }`}
          >
            {formatSlotRange(slot)}
          </button>
        ))}
      </div>
    </div>
  );
}
