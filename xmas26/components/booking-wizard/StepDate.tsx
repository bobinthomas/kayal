import { formatEventDate, optionLabel, xmasEvent, type MenuOption } from "@/data/xmas-event";
import { openDates } from "./StepMenuOption";

export default function StepDate({
  menuOption,
  blocked,
  selected,
  onSelect,
}: {
  menuOption: MenuOption;
  blocked: Set<string>;
  selected: string | null;
  onSelect: (eventDate: string) => void;
}) {
  // A date with every pickup slot closed is as good as closed.
  const dates = openDates(menuOption, blocked).filter((date) =>
    xmasEvent.pickupTimeSlots.some((slot) => !blocked.has(`${menuOption}|${date}|${slot}`)),
  );

  return (
    <div>
      <h2 className="font-semibold text-2xl text-leaf">Which date? ({optionLabel(menuOption)})</h2>
      <p className="mt-1 text-ink/70">Pickup from Kayal Foods on the day.</p>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {dates.map((date) => (
          <button
            key={date}
            type="button"
            onClick={() => onSelect(date)}
            className={`step-card rounded-xl border-2 px-4 py-4 text-center font-semibold text-leaf hover:border-leaf ${
              selected === date ? "border-leaf bg-leaf/10" : "border-leaf/20 bg-white"
            }`}
          >
            {formatEventDate(date)}
          </button>
        ))}
      </div>
    </div>
  );
}
