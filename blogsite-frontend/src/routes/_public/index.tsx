import { createFileRoute } from "@tanstack/react-router";
import { Home } from "../../features/vlog/Public";

export const Route = createFileRoute("/_public/")({
  component: Home,
});
