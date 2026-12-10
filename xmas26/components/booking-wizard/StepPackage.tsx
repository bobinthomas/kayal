import {
  formatCents,
  packageSizes,
  paymentMethodLabel,
  xmasEvent,
  type PackageSize,
  type PaymentMethod,
} from "@/data/xmas-event";

const METHODS: { method: PaymentMethod; hint: string }[] = [
  { method: "whatsapp_cash", hint: "For our WhatsApp group members." },
  { method: "card", hint: "Card, or not in our WhatsApp group." },
];

export default function StepPackage({
  packageSize,
  paymentMethod,
  onPackageChange,
  onPaymentMethodChange,
  onNext,
}: {
  packageSize: PackageSize | null;
  paymentMethod: PaymentMethod | null;
  onPackageChange: (size: PackageSize) => void;
  onPaymentMethodChange: (method: PaymentMethod) => void;
  onNext: () => void;
}) {
  const prices = xmasEvent.packagePrices;
  const price = packageSize && paymentMethod ? prices[packageSize][paymentMethod] : null;

  return (
    <div>
      <h2 className="font-semibold text-2xl text-leaf">How many people?</h2>
      <div className="mt-6 grid grid-cols-3 gap-3">
        {packageSizes.map((size) => (
          <button
            key={size}
            type="button"
            onClick={() => onPackageChange(size)}
            className={`step-card rounded-xl border-2 px-2 py-4 text-center font-semibold hover:border-leaf ${
              packageSize === size ? "border-leaf bg-leaf/10 text-leaf" : "border-leaf/20 bg-white text-leaf"
            }`}
          >
            {size} people
            <span className="mt-1 block text-xs font-normal text-ink/60">
              from {formatCents(prices[size].whatsapp_cash)}
            </span>
          </button>
        ))}
      </div>

      <h3 className="mt-8 font-semibold text-lg text-leaf">Which price?</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {METHODS.map(({ method, hint }) => (
          <button
            key={method}
            type="button"
            onClick={() => onPaymentMethodChange(method)}
            className={`step-card rounded-xl border-2 px-4 py-4 text-left hover:border-leaf ${
              paymentMethod === method ? "border-leaf bg-leaf/10" : "border-leaf/20 bg-white"
            }`}
          >
            <span className="font-semibold text-leaf">{paymentMethodLabel(method)}</span>
            <p className="mt-1 text-sm text-ink/70">{hint}</p>
            <p className="mt-1 text-sm font-semibold text-chilli">Advance payment for all bookings.</p>
            {packageSize && (
              <p className="mt-1 text-sm font-semibold text-ink">
                {formatCents(prices[packageSize][method])}
              </p>
            )}
          </button>
        ))}
      </div>

      {price !== null && (
        <p className="mt-6 text-lg font-semibold text-clay">Total: {formatCents(price)}</p>
      )}

      <button
        type="button"
        disabled={!packageSize || !paymentMethod}
        onClick={onNext}
        className="mt-6 inline-flex min-h-12 items-center rounded-full bg-leaf px-8 font-semibold text-cream hover:bg-banana-dark disabled:cursor-not-allowed disabled:opacity-50"
      >
        Continue
      </button>
    </div>
  );
}
