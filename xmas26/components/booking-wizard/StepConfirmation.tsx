import { xmasEvent } from "@/data/xmas-event";
import { track } from "@/lib/analytics";

export default function StepConfirmation({ onReset }: { onReset: () => void }) {
  const waMessage = encodeURIComponent(
    "Hi Kayal! I've just submitted a Christmas Specials booking request.",
  );

  return (
    <div className="rounded-2xl bg-curryleaf/15 p-8 text-center ring-1 ring-curryleaf/40">
      <p className="font-semibold text-2xl text-leaf">Request received!</p>
      <p className="mt-2 text-ink/80">
        Your Christmas Specials booking request is pending review. We&apos;ll confirm by phone or
        WhatsApp once we&apos;ve checked your payment.
      </p>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <a
          href={`tel:${xmasEvent.contact.phone.tel}`}
          onClick={() => track("call_click", { step: "done" })}
          className="inline-flex min-h-11 items-center rounded-full border border-leaf px-6 text-sm font-semibold text-leaf hover:bg-leaf hover:text-cream"
        >
          Call {xmasEvent.contact.phone.display}
        </a>
        <a
          href={`https://wa.me/${xmasEvent.contact.whatsapp.number}?text=${waMessage}`}
          onClick={() => track("whatsapp_click", { step: "done" })}
          className="inline-flex min-h-11 items-center rounded-full bg-leaf px-6 text-sm font-semibold text-cream hover:bg-banana-dark"
        >
          Message us on WhatsApp
        </a>
      </div>
      <button
        type="button"
        onClick={onReset}
        className="mt-6 text-sm font-semibold text-leaf hover:underline"
      >
        Make another booking
      </button>
    </div>
  );
}
