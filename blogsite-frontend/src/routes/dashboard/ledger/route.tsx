import { createFileRoute, Outlet } from "@tanstack/react-router";

function LedgerLayout() {
  return <Outlet />;
}

export const Route = createFileRoute("/dashboard/ledger")({
  component: LedgerLayout,
});
