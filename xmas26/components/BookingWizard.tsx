"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchAvailability, submitBooking, uploadReceipt, type AvailabilityBlock } from "@/lib/api";
import { track } from "@/lib/analytics";
import { bookingsOpen, withFixedChoices, xmasEvent, formatEventDate } from "@/data/xmas-event";
import StepMenuOption from "./booking-wizard/StepMenuOption";
import StepDate from "./booking-wizard/StepDate";
import StepTimeSlot from "./booking-wizard/StepTimeSlot";
import StepPackage from "./booking-wizard/StepPackage";
import StepDishes from "./booking-wizard/StepDishes";
import StepContactDetails from "./booking-wizard/StepContactDetails";
import StepReview from "./booking-wizard/StepReview";
import StepPayment from "./booking-wizard/StepPayment";
import StepConfirmation from "./booking-wizard/StepConfirmation";
import { initialWizardState, STEPS, type Step, type WizardState } from "./booking-wizard/types";

const STEP_LABEL: Record<Step, string> = {
  option: "Menu",
  date: "Date",
  timeslot: "Pickup time",
  package: "Package",
  dishes: "Dishes",
  contact: "Your details",
  review: "Review",
  payment: "Payment",
  done: "Done",
};

export default function BookingWizard() {
  const [step, setStep] = useState<Step>("option");
  const [state, setState] = useState<WizardState>(initialWizardState);
  const [submitStatus, setSubmitStatus] = useState<"idle" | "submitting" | "error">("idle");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<AvailabilityBlock[]>([]);
  // Checked after mount: the page is a static export built before the
  // closing date, so the build-time answer can't be trusted.
  const [open, setOpen] = useState(true);

  function patch(update: Partial<WizardState>) {
    setState((prev) => ({ ...prev, ...update }));
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- depends on the visitor's clock
    setOpen(bookingsOpen());
  }, []);

  useEffect(() => {
    track("step_view", { step });
  }, [step]);

  useEffect(() => {
    // Fails open (empty blocks) while loading — submit-booking.ts is the
    // authoritative check, so a brief stale/loading window here is harmless.
    fetchAvailability().then((result) => {
      if (result.ok) setBlocks(result.blocks);
    });
  }, []);

  // "option|date" for whole-date blocks, "option|date|slot" for slot blocks.
  const blocked = useMemo(() => {
    const set = new Set<string>();
    for (const b of blocks) {
      set.add(b.time_slot === "" ? `${b.menu_option}|${b.event_date}` : `${b.menu_option}|${b.event_date}|${b.time_slot}`);
    }
    return set;
  }, [blocks]);

  async function handleSubmit(file: File | null) {
    setSubmitStatus("submitting");
    setSubmitError(null);

    let receiptKey: string | undefined;
    if (file) {
      const uploadResult = await uploadReceipt(file);
      if (!uploadResult.ok) {
        setSubmitStatus("error");
        setSubmitError(uploadResult.error);
        return;
      }
      receiptKey = uploadResult.key;
    }

    const result = await submitBooking({
      website: state.website,
      menuOption: state.menuOption!,
      eventDate: state.eventDate!,
      timeSlot: state.timeSlot!,
      packageSize: state.packageSize!,
      selections: withFixedChoices(state.menuOption!, state.selections),
      paymentMethod: state.paymentMethod!,
      name: state.name,
      phone: state.phone,
      email: state.email || undefined,
      notes: state.notes || undefined,
      receiptKey,
      paymentReference: state.paymentReference.trim() || undefined,
    });
    if (result.ok) {
      track("booking_submitted", { step: "payment", detail: state.menuOption! });
      setSubmitStatus("idle");
      setStep("done");
    } else {
      track("booking_submit_failed", { step: "payment", detail: result.error });
      setSubmitStatus("error");
      setSubmitError(result.error);
    }
  }

  function reset() {
    setState(initialWizardState);
    setSubmitStatus("idle");
    setSubmitError(null);
    setStep("option");
  }

  if (!open && step !== "done") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-2xl bg-chilli/10 p-8 text-center ring-1 ring-chilli/30">
          <p className="font-semibold text-2xl text-chilli">Christmas bookings are closed</p>
          <p className="mt-2 text-ink/80">
            Bookings closed on {formatEventDate(xmasEvent.bookingCloses)}. Please call us on{" "}
            <a href={`tel:${xmasEvent.contact.phone.tel}`} className="font-semibold underline">
              {xmasEvent.contact.phone.display}
            </a>{" "}
            and we&apos;ll do our best to help.
          </p>
        </div>
      </div>
    );
  }

  const stepIndex = STEPS.indexOf(step);
  const total = STEPS.length - 1;
  const showProgress = step !== "done";

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      {showProgress && (
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">
            Step {stepIndex + 1} of {total} — {STEP_LABEL[step]}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-leaf/10">
            <div
              className="h-full rounded-full bg-leaf transition-all"
              style={{ width: `${((stepIndex + 1) / total) * 100}%` }}
            />
          </div>
          {step !== "option" && (
            <button
              type="button"
              onClick={() => setStep(STEPS[Math.max(0, stepIndex - 1)])}
              className="mt-4 text-sm font-semibold text-leaf hover:underline"
            >
              ← Back
            </button>
          )}
        </div>
      )}

      {step === "option" && (
        <StepMenuOption
          blocked={blocked}
          selected={state.menuOption}
          onSelect={(menuOption) => {
            track("option_selected", { step: "option", detail: menuOption });
            // Dishes and dates differ per option, so a switch starts them over.
            if (menuOption !== state.menuOption) {
              patch({ menuOption, eventDate: null, timeSlot: null, selections: {} });
            }
            setStep("date");
          }}
        />
      )}

      {step === "date" && state.menuOption && (
        <StepDate
          menuOption={state.menuOption}
          blocked={blocked}
          selected={state.eventDate}
          onSelect={(eventDate) => {
            track("date_selected", { step: "date", detail: eventDate });
            patch({ eventDate, timeSlot: eventDate === state.eventDate ? state.timeSlot : null });
            setStep("timeslot");
          }}
        />
      )}

      {step === "timeslot" && state.menuOption && state.eventDate && (
        <StepTimeSlot
          menuOption={state.menuOption}
          eventDate={state.eventDate}
          timeSlot={state.timeSlot}
          blocked={blocked}
          onSelect={(timeSlot) => {
            track("time_slot_selected", { step: "timeslot", detail: timeSlot });
            patch({ timeSlot });
            setStep("package");
          }}
        />
      )}

      {step === "package" && (
        <StepPackage
          packageSize={state.packageSize}
          paymentMethod={state.paymentMethod}
          onPackageChange={(packageSize) => patch({ packageSize })}
          onPaymentMethodChange={(paymentMethod) => patch({ paymentMethod })}
          onNext={() => {
            track("details_selected", {
              step: "package",
              detail: `${state.packageSize} people / ${state.paymentMethod}`,
            });
            setStep("dishes");
          }}
        />
      )}

      {step === "dishes" && state.menuOption && state.packageSize && (
        <StepDishes
          menuOption={state.menuOption}
          packageSize={state.packageSize}
          selections={state.selections}
          onPick={(courseId, choiceId) =>
            setState((prev) => ({ ...prev, selections: { ...prev.selections, [courseId]: choiceId } }))
          }
          onNext={() => {
            track("dishes_selected", {
              step: "dishes",
              detail: Object.values(state.selections).join(", "),
            });
            setStep("contact");
          }}
        />
      )}

      {step === "contact" && (
        <StepContactDetails
          state={state}
          onChange={patch}
          onNext={() => {
            track("contact_details_submitted", { step: "contact" });
            setStep("review");
          }}
        />
      )}

      {step === "review" && (
        <StepReview
          state={state}
          onEdit={(target) => setStep(target)}
          onContinue={() => {
            track("review_continued", { step: "review" });
            setStep("payment");
          }}
        />
      )}

      {step === "payment" && (
        <StepPayment
          state={state}
          onReferenceChange={(paymentReference) => patch({ paymentReference })}
          status={submitStatus === "submitting" ? "submitting" : submitStatus === "error" ? "error" : "idle"}
          error={submitError}
          onSubmit={handleSubmit}
        />
      )}

      {step === "done" && <StepConfirmation onReset={reset} />}
    </div>
  );
}
