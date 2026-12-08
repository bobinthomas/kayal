import type { MenuOption, PackageSize, PaymentMethod, Selections } from "@/data/xmas-event";

export type Step =
  | "option"
  | "date"
  | "timeslot"
  | "package"
  | "dishes"
  | "contact"
  | "review"
  | "payment"
  | "done";

export const STEPS: Step[] = [
  "option",
  "date",
  "timeslot",
  "package",
  "dishes",
  "contact",
  "review",
  "payment",
  "done",
];

export type WizardState = {
  menuOption: MenuOption | null;
  eventDate: string | null;
  timeSlot: string | null;
  packageSize: PackageSize | null;
  paymentMethod: PaymentMethod | null;
  selections: Selections;
  name: string;
  phone: string;
  email: string;
  notes: string;
  website: string; // honeypot
  receiptKey: string | null;
  paymentReference: string;
};

export const initialWizardState: WizardState = {
  menuOption: null,
  eventDate: null,
  timeSlot: null,
  packageSize: null,
  paymentMethod: null,
  selections: {},
  name: "",
  phone: "",
  email: "",
  notes: "",
  website: "",
  receiptKey: null,
  paymentReference: "",
};
