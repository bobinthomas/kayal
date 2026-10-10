import type { Metadata } from "next";
import Shop, { type View } from "@/components/Shop";

// Title, description and share image per storefront path, so a link sent on
// WhatsApp / Messenger previews the page it opens. Images: public/og/*.jpg
// (1200×630).
const PAGES: Record<View, { title: string; description: string; image: string }> = {
  home: {
    title: "Order online — Kayal Foods",
    description: "Weekend specials, our restaurant menu and Kerala groceries — delivered across North West Sydney or ready for pickup.",
    image: "/og/home.jpg",
  },
  specials: {
    title: "Weekend Specials — Kayal Foods",
    description: "Order ahead for this weekend's Kerala specials from Kayal Foods — delivery or pickup in North West Sydney.",
    image: "/og/specials.jpg",
  },
  menu: {
    title: "Restaurant Menu — Kayal Foods",
    description: "Order Kerala dishes from Kayal Foods for delivery across North West Sydney or pickup.",
    image: "/og/menu.jpg",
  },
  groceries: {
    title: "Groceries — Kayal Foods",
    description: "Add Kerala groceries to your Kayal Foods order — delivery across North West Sydney or pickup.",
    image: "/og/groceries.jpg",
  },
  cart: { title: "Your basket — Kayal Foods", description: "Review your Kayal Foods order.", image: "/og/home.jpg" },
  checkout: { title: "Checkout — Kayal Foods", description: "Place your Kayal Foods order.", image: "/og/home.jpg" },
  orders: { title: "My orders — Kayal Foods", description: "Track your Kayal Foods orders.", image: "/og/home.jpg" },
  info: {
    title: "Delivery & info — Kayal Foods",
    description: "Delivery areas, pickup and payment for Kayal Foods online orders.",
    image: "/og/home.jpg",
  },
};

export function pageMetadata(view: View): Metadata {
  const p = PAGES[view];
  return {
    title: p.title,
    description: p.description,
    openGraph: { title: p.title, description: p.description, images: [{ url: p.image, width: 1200, height: 630 }], type: "website" },
    twitter: { card: "summary_large_image", title: p.title, description: p.description, images: [p.image] },
  };
}

/** Storefront page body (the view itself is read from the URL on load). */
export default function StorePage() {
  return (
    <div className="font-jakarta">
      <Shop />
    </div>
  );
}
