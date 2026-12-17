import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "../../features/vlog/Public";

export const Route = createFileRoute("/_public")({
  component: PublicLayout,
});
