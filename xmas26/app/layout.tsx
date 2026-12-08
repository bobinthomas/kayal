import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Christmas Specials 2026 — Kayal Foods",
  description:
    "Book Kayal Foods Christmas Specials 2026 — Kerala Christmas feast packages for 2, 4 or 10 people, pickup from Moorebank. Booking only.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-AU" className="h-full antialiased">
      <body className="min-h-full bg-cream text-ink">{children}</body>
    </html>
  );
}
