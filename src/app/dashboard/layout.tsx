import React from "react";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  return (
    <DashboardShell
      user={ctx.user}
      activeWorkspace={ctx.workspace}
      role={ctx.role}
      workspaces={ctx.workspaces}
    >
      {children}
    </DashboardShell>
  );
}
