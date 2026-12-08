import {
  formatQuantity,
  optionLabel,
  xmasEvent,
  type MenuOption,
  type PackageSize,
  type Selections,
} from "@/data/xmas-event";

export default function StepDishes({
  menuOption,
  packageSize,
  selections,
  onPick,
  onNext,
}: {
  menuOption: MenuOption;
  packageSize: PackageSize;
  selections: Selections;
  onPick: (courseId: string, choiceId: string) => void;
  onNext: () => void;
}) {
  const courses = xmasEvent.options[menuOption].courses;
  const complete = courses.every(
    (course) => course.choices.length === 1 || course.choices.some((c) => c.id === selections[course.id]),
  );

  return (
    <div>
      <h2 className="font-semibold text-2xl text-leaf">Choose your dishes</h2>
      <p className="mt-1 text-ink/70">
        {optionLabel(menuOption)} for {packageSize} people. Pick one from each line.
      </p>

      <div className="mt-6 space-y-6">
        {courses.map((course) => {
          if (course.choices.length === 1) {
            const only = course.choices[0];
            return (
              <div key={course.id} className="rounded-xl border border-leaf/15 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">
                  Included · {formatQuantity((only.qty ?? course.qty)[packageSize])}
                </p>
                <p className="mt-1 font-medium text-ink">{only.name}</p>
              </div>
            );
          }
          return (
            <fieldset key={course.id}>
              <legend className="font-semibold text-leaf">{course.label}</legend>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {course.choices.map((choice) => {
                  const active = selections[course.id] === choice.id;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onPick(course.id, choice.id)}
                      className={`step-card rounded-xl border-2 px-3 py-3 text-left hover:border-leaf ${
                        active ? "border-leaf bg-leaf text-cream" : "border-leaf/20 bg-white text-leaf"
                      }`}
                    >
                      <span className="block font-semibold">
                        {active && "✓ "}
                        {choice.name}
                      </span>
                      <span className={`block text-xs ${active ? "text-cream/80" : "text-ink/60"}`}>
                        {formatQuantity((choice.qty ?? course.qty)[packageSize])}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </div>

      <button
        type="button"
        disabled={!complete}
        onClick={onNext}
        className="mt-8 inline-flex min-h-12 items-center rounded-full bg-leaf px-8 font-semibold text-cream hover:bg-banana-dark disabled:cursor-not-allowed disabled:opacity-50"
      >
        Continue
      </button>
      {!complete && <p className="mt-3 text-sm text-ink/60">Pick one dish from each line to continue.</p>}
    </div>
  );
}
