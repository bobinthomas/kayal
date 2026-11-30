import type { Metadata } from "next";

// The kitchen page is a client component, so it cannot export metadata.
// This server layout sets the robots meta for everything under /kitchen.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function KitchenLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
