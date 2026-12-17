import { createFileRoute, Outlet } from "@tanstack/react-router";

function VlogLayout() {
  return <Outlet />;
}

export const Route = createFileRoute("/_public/vlog")({
  component: VlogLayout,
});
