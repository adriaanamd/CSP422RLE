import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Guard } from "../../../features/auth/Auth";

function OwnerLayout() {
  return (
    <Guard owner>
      <Outlet />
    </Guard>
  );
}

export const Route = createFileRoute("/dashboard/_owner")({
  component: OwnerLayout,
});
