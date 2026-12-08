import {
  formatCents,
  formatEventDate,
  menuOptions,
  sydneyToday,
  xmasEvent,
  type MenuOption,
} from "@/data/xmas-event";

// Dates still bookable for an option: not past, not closed by the admin.
export function openDates(option: MenuOption, blocked: Set<string>): string[] {
  const today = sydneyToday();
  return xmasEvent.options[option].dates.filter(
    (date) => date >= today && !blocked.has(`${option}|${date}`),
  );
}

export default function StepMenuOption({
  blocked,
  selected,
  onSelect,
}: {
  blocked: Set<string>;
  selected: MenuOption | null;
  onSelect: (option: MenuOption) => void;
}) {
  const options = menuOptions.filter((option) => openDates(option, blocked).length > 0);
  const prices = xmasEvent.packagePrices;

  return (
    <div>
      <h2 className="font-semibold text-2xl text-leaf">Which Christmas menu?</h2>
      <p className="mt-1 text-ink/70">
        Pickup only, from Kayal Foods. Packages for 2, 4 or 10 people from{" "}
        {formatCents(prices[2].whatsapp_cash)}. You&apos;ll choose your dishes in a later step.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {options.map((option) => {
          const menu = xmasEvent.options[option];
          return (
            <button
              key={option}
              type="button"
              onClick={() => onSelect(option)}
              className={`step-card flex flex-col rounded-2xl border-2 p-5 text-left hover:border-leaf ${
                selected === option ? "border-leaf bg-leaf/10" : "border-leaf/20 bg-white"
              }`}
            >
              <span className="font-semibold text-xl text-chilli">{menu.label}</span>
              <span className="mt-1 text-xs font-semibold uppercase tracking-wide text-ink/50">
                {openDates(option, blocked).map(formatEventDate).join(" · ")}
              </span>
              <ul className="mt-3 space-y-1 text-sm text-ink/80">
                {menu.courses.map((course) => (
                  <li key={course.id}>
                    {course.choices.length === 1 ? course.choices[0].name : course.label}
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      {options.length === 0 && (
        <p className="mt-6 rounded-xl bg-chilli/10 px-4 py-3 font-medium text-chilli">
          All dates are fully booked. Please call us on {xmasEvent.contact.phone.display}.
        </p>
      )}
    </div>
  );
}
