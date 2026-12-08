/**
 * Single source of truth for Christmas Specials 2026: menu options, dishes,
 * quantities, dates, pickup slots and prices. Never hard-code any of these in
 * components or API handlers, import from here.
 *
 * Imported by both the client wizard (live price display) and the Pages
 * Functions (server-side validation and price recompute), since it's plain TS
 * with no client-only APIs.
 */

export type MenuOption = "option1" | "option2";
export type PaymentMethod = "whatsapp_cash" | "card";
export type PackageSize = 2 | 4 | 10;

export const packageSizes: PackageSize[] = [2, 4, 10];
export const menuOptions: MenuOption[] = ["option1", "option2"];

// How much of a dish a package gets. The kitchen view adds these up per dish,
// so keep the unit consistent for the same dish across bookings.
export type Quantity = { n: number; unit: "pcs" | "500g" | "650g" | "serves" };

export type Choice = {
  id: string;
  name: string;
  // Overrides the course quantity when a choice comes in a different amount
  // (e.g. 4 appam vs 8 idiyappam).
  qty?: Record<PackageSize, Quantity>;
};

export type Course = {
  id: string;
  label: string; // the menu line as printed on the flyer
  choices: Choice[]; // one choice = fixed dish, nothing to pick
  qty: Record<PackageSize, Quantity>;
};

export type OptionMenu = {
  label: string;
  dates: string[]; // 'YYYY-MM-DD'
  courses: Course[];
};

const pcs = (a: number, b: number, c: number): Record<PackageSize, Quantity> => ({
  2: { n: a, unit: "pcs" },
  4: { n: b, unit: "pcs" },
  10: { n: c, unit: "pcs" },
});
const tubs = (
  a: [number, Quantity["unit"]],
  b: [number, Quantity["unit"]],
  c: [number, Quantity["unit"]],
): Record<PackageSize, Quantity> => ({
  2: { n: a[0], unit: a[1] },
  4: { n: b[0], unit: b[1] },
  10: { n: c[0], unit: c[1] },
});
const serves: Record<PackageSize, Quantity> = {
  2: { n: 2, unit: "serves" },
  4: { n: 4, unit: "serves" },
  10: { n: 10, unit: "serves" },
};

const starter: Course = {
  id: "starter",
  label: "Beef Cutlets / Chicken Porichathu",
  choices: [
    { id: "beef-cutlets", name: "Beef Cutlets" },
    { id: "chicken-porichathu", name: "Chicken Porichathu" },
  ],
  qty: pcs(2, 4, 10),
};

const dessert: Course = {
  id: "dessert",
  label: "Fruit Salad / Gulab Jamun / Rasmalai",
  choices: [
    { id: "fruit-salad", name: "Fruit Salad" },
    { id: "gulab-jamun", name: "Gulab Jamun" },
    { id: "rasmalai", name: "Rasmalai" },
  ],
  qty: serves,
};

export const xmasEvent = {
  name: "Christmas Specials 2026",

  // Last day (Sydney time) a booking is accepted. Enforced in the wizard and
  // in submit-booking.ts.
  bookingCloses: "2026-12-20",

  // Pickup only. 'HH:MM', 24-hour; each slot is one hour inside the window.
  pickupWindow: { open: "11:30", close: "14:30" },
  pickupTimeSlots: ["11:30", "12:30", "13:30"],

  // All prices in cents, per package. Same for both options.
  packagePrices: {
    2: { whatsapp_cash: 6000, card: 8000 },
    4: { whatsapp_cash: 10000, card: 15000 },
    10: { whatsapp_cash: 25000, card: 30000 },
  } as Record<PackageSize, Record<PaymentMethod, number>>,

  options: {
    option1: {
      label: "Option 1",
      dates: ["2026-12-25", "2026-12-26", "2026-12-27", "2027-01-01", "2027-01-02", "2027-01-03"],
      courses: [
        starter,
        {
          id: "bread",
          label: "Appam / Idiyappam",
          choices: [
            { id: "appam", name: "Appam", qty: pcs(4, 8, 20) },
            { id: "idiyappam", name: "Idiyappam", qty: pcs(8, 12, 30) },
          ],
          qty: pcs(4, 8, 20),
        },
        {
          id: "curry",
          label: "Duck Roast / Mutton Stew / Fish Molee",
          choices: [
            { id: "duck-roast", name: "Duck Roast" },
            { id: "mutton-stew", name: "Mutton Stew" },
            { id: "fish-molee", name: "Fish Molee" },
          ],
          qty: tubs([1, "500g"], [2, "500g"], [4, "500g"]),
        },
        {
          id: "rice",
          label: "Chicken / Goat Biriyani or Fried Rice & Chilli Chicken",
          choices: [
            { id: "chicken-biriyani", name: "Chicken Biriyani" },
            { id: "goat-biriyani", name: "Goat Biriyani" },
            { id: "fried-rice-chilli-chicken", name: "Fried Rice & Chilli Chicken" },
          ],
          qty: serves,
        },
        {
          id: "ularthiyathu",
          label: "Pork / Beef Ularthiyathu",
          choices: [
            { id: "pork-ularthiyathu", name: "Pork Ularthiyathu" },
            { id: "beef-ularthiyathu", name: "Beef Ularthiyathu" },
          ],
          qty: tubs([1, "500g"], [2, "500g"], [2, "500g"]),
        },
        dessert,
      ],
    },
    option2: {
      label: "Option 2",
      dates: ["2026-12-23", "2026-12-24", "2026-12-25", "2027-01-01", "2027-01-02", "2027-01-03"],
      courses: [
        starter,
        {
          id: "vevichathu",
          label: "Chakka / Kappa Vevichathu",
          choices: [
            { id: "chakka-vevichathu", name: "Chakka Vevichathu" },
            { id: "kappa-vevichathu", name: "Kappa Vevichathu" },
          ],
          qty: tubs([1, "500g"], [2, "500g"], [4, "500g"]),
        },
        {
          id: "curry",
          label: "Panni Piralan / Beef Curry",
          choices: [
            { id: "panni-piralan", name: "Panni Piralan" },
            { id: "beef-curry", name: "Beef Curry" },
          ],
          qty: tubs([1, "500g"], [1, "650g"], [2, "650g"]),
        },
        {
          id: "meals",
          label: "Kerala meals",
          choices: [
            {
              id: "kerala-meals",
              name: "Choru, Beef Ularthiyathu, Fish Curry, Thoran, Moru Curry, Unakkameen Chathachathu, Achar & Pappadam",
            },
          ],
          qty: serves,
        },
        dessert,
      ],
    },
  } as Record<MenuOption, OptionMenu>,

  contact: {
    phone: { display: "(02) 9734 9634", tel: "+61297349634" },
    whatsapp: { number: "61400250111" },
  },

  bankDetails: {
    accountName: "Kayal",
    bsb: "062196",
    accountNumber: "11583109",
  },
} as const;

// Dish picks: course id -> choice id.
export type Selections = Record<string, string>;

export function optionLabel(option: MenuOption): string {
  return xmasEvent.options[option].label;
}

export function datesForOption(option: MenuOption): string[] {
  return [...xmasEvent.options[option].dates];
}

export function isValidDateForOption(option: MenuOption, eventDate: string): boolean {
  return datesForOption(option).includes(eventDate);
}

export function isValidTimeSlot(timeSlot: string): boolean {
  return (xmasEvent.pickupTimeSlots as readonly string[]).includes(timeSlot);
}

export function allEventDates(): string[] {
  return [...new Set(menuOptions.flatMap(datesForOption))].sort();
}

// Local 'YYYY-MM-DD' for a given Date (or now), to compare against event dates.
export function todayAsEventDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// 'YYYY-MM-DD' in Sydney, so the closing date means the same thing on the
// server (UTC) and in every customer's browser.
export function sydneyToday(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
}

export function bookingsOpen(now: Date = new Date()): boolean {
  return sydneyToday(now) <= xmasEvent.bookingCloses;
}

// The next event date on or after today, falling back to the last date if
// every event date is already in the past.
export function nextEventDate(now: Date = new Date()): string {
  const today = todayAsEventDate(now);
  const dates = allEventDates();
  return dates.find((d) => d >= today) ?? dates[dates.length - 1];
}

// Course choices with a single dish need no pick; fill them in so the stored
// booking always lists every dish.
export function withFixedChoices(option: MenuOption, selections: Selections): Selections {
  const filled: Selections = { ...selections };
  for (const course of xmasEvent.options[option].courses) {
    if (course.choices.length === 1) filled[course.id] = course.choices[0].id;
  }
  return filled;
}

// Returns the cleaned selections, or null if any course is missing or has an
// unknown choice. Unknown course ids are dropped.
export function validateSelections(option: MenuOption, raw: unknown): Selections | null {
  if (!raw || typeof raw !== "object") return null;
  const input = withFixedChoices(option, raw as Selections);
  const clean: Selections = {};
  for (const course of xmasEvent.options[option].courses) {
    const pick = input[course.id];
    if (!course.choices.some((c) => c.id === pick)) return null;
    clean[course.id] = pick;
  }
  return clean;
}

export type PickedDish = { course: Course; choice: Choice; qty: Quantity };

// The chosen dish and its quantity for each course, in menu order. Tolerates
// incomplete selections (skips courses without a valid pick).
export function pickedDishes(
  option: MenuOption,
  packageSize: PackageSize,
  selections: Selections,
): PickedDish[] {
  const out: PickedDish[] = [];
  for (const course of xmasEvent.options[option].courses) {
    const choice = course.choices.find((c) => c.id === selections[course.id]);
    if (!choice) continue;
    out.push({ course, choice, qty: (choice.qty ?? course.qty)[packageSize] });
  }
  return out;
}

export function formatQuantity(q: Quantity): string {
  switch (q.unit) {
    case "pcs":
      return `${q.n} pcs`;
    case "serves":
      return `serves ${q.n}`;
    default:
      return `${q.n} × ${q.unit}`;
  }
}

// One line per dish, e.g. "Duck Roast — 2 × 500g". Used in emails.
export function dishLines(
  option: MenuOption,
  packageSize: PackageSize,
  selections: Selections,
): string[] {
  return pickedDishes(option, packageSize, selections).map(
    (d) => `${d.choice.name} — ${formatQuantity(d.qty)}`,
  );
}

export function parseSelections(json: string | null): Selections {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" ? (parsed as Selections) : {};
  } catch {
    return {};
  }
}

export function formatTimeSlot(timeSlot: string): string {
  const [hourStr, minuteStr] = timeSlot.split(":");
  const hour = Number(hourStr);
  const period = hour >= 12 ? "pm" : "am";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return minuteStr === "00" ? `${hour12}${period}` : `${hour12}:${minuteStr}${period}`;
}

// "11:30am – 12:30pm" for a one-hour pickup slot.
export function formatSlotRange(timeSlot: string): string {
  const [h, m] = timeSlot.split(":").map(Number);
  const end = `${String(h + 1).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return `${formatTimeSlot(timeSlot)} – ${formatTimeSlot(end)}`;
}

export function formatEventDate(eventDate: string): string {
  // Parse as a local calendar date (not UTC-shifted) purely for display.
  const [year, month, day] = eventDate.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function computePriceCents(input: {
  packageSize?: PackageSize;
  paymentMethod: PaymentMethod;
}): number {
  const packageSize = input.packageSize;
  if (!packageSize || !(packageSize in xmasEvent.packagePrices)) return 0;
  return xmasEvent.packagePrices[packageSize][input.paymentMethod];
}

export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

export function paymentMethodLabel(method: PaymentMethod): string {
  return method === "whatsapp_cash" ? "WhatsApp Members Special Price" : "Card / Non-WhatsApp";
}
