import type { Metadata } from "next";

// The dashboard page is a client component, so it cannot export metadata.
// This server layout sets the robots meta for everything under /dashboard.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
