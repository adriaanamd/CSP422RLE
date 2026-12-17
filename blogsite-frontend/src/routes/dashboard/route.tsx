import { createFileRoute, redirect } from "@tanstack/react-router";
import { Guard } from "../../features/auth/Auth";
import { WorkLayout } from "../../features/dashboard/Dashboard";
import { hasStoredWorkspaceSession } from "../../services/store";

function DashboardLayout() {
  return (
    <Guard>
      <WorkLayout />
    </Guard>
  );
}

export const Route = createFileRoute("/dashboard")({
  beforeLoad: () => {
    if (typeof window !== "undefined" && !hasStoredWorkspaceSession()) {
      throw redirect({ to: "/login", replace: true });
    }
  },
  component: DashboardLayout,
});
