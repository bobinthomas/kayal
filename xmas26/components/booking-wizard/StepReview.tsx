import {
  computePriceCents,
  formatCents,
  formatEventDate,
  formatQuantity,
  formatSlotRange,
  optionLabel,
  paymentMethodLabel,
  pickedDishes,
  withFixedChoices,
} from "@/data/xmas-event";
import type { Step, WizardState } from "./types";

type EditableStep = Extract<Step, "option" | "date" | "timeslot" | "package" | "dishes" | "contact">;

export default function StepReview({
  state,
  onEdit,
  onContinue,
}: {
  state: WizardState;
  onEdit: (step: EditableStep) => void;
  onContinue: () => void;
}) {
  const price = computePriceCents({
    packageSize: state.packageSize ?? undefined,
    paymentMethod: state.paymentMethod!,
  });
  const dishes = pickedDishes(
    state.menuOption!,
    state.packageSize!,
    withFixedChoices(state.menuOption!, state.selections),
  );

  const row = (label: string, value: React.ReactNode, step: EditableStep) => (
    <div className="flex items-start justify-between gap-4 border-b border-leaf/10 py-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">{label}</p>
        <div className="font-medium text-ink">{value}</div>
      </div>
      <button type="button" onClick={() => onEdit(step)} className="text-sm font-semibold text-leaf hover:underline">
        Edit
      </button>
    </div>
  );

  return (
    <div>
      <h2 className="font-semibold text-2xl text-leaf">Review your booking</h2>

      <div className="mt-6 rounded-2xl border border-leaf/15 bg-white p-6">
        {row("Menu", optionLabel(state.menuOption!), "option")}
        {row("Pickup date", formatEventDate(state.eventDate!), "date")}
        {row("Pickup time", formatSlotRange(state.timeSlot!), "timeslot")}
        {row("Package", `${state.packageSize} people`, "package")}
        {row(
          "Dishes",
          <ul className="mt-1 space-y-0.5">
            {dishes.map((d) => (
              <li key={d.course.id}>
                {d.choice.name} <span className="text-ink/50">· {formatQuantity(d.qty)}</span>
              </li>
            ))}
          </ul>,
          "dishes",
        )}
        {row("Price", paymentMethodLabel(state.paymentMethod!), "package")}
        {row("Name", state.name, "contact")}
        {row("Phone", state.phone, "contact")}
        <div className="flex items-center justify-between pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">Total</p>
          <p className="text-xl font-semibold text-clay">{formatCents(price)}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onContinue}
        className="mt-6 inline-flex min-h-12 items-center rounded-full bg-chilli px-8 font-semibold text-cream hover:bg-clay"
      >
        Continue to payment
      </button>
      <p className="mt-3 text-sm text-ink/60">
        Next, we&apos;ll show you the advance payment details to confirm your booking.
      </p>
    </div>
  );
}
