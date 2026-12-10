import { ReactNode } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";

/** Shell for all authenticated pages (dashboard, tickets, KB, analytics, settings, team). */
export default function AppLayout({ children }: { children: ReactNode }) {
  return <DashboardLayout>{children}</DashboardLayout>;
}
