import { createFileRoute, Outlet } from "@tanstack/react-router";

function VlogLayout() {
  return <Outlet />;
}

export const Route = createFileRoute("/dashboard/_owner/vlog")({
  component: VlogLayout,
});
