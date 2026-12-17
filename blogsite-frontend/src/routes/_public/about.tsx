import { createFileRoute } from "@tanstack/react-router";
import { About } from "../../features/vlog/Public";

export const Route = createFileRoute("/_public/about")({
  component: About,
});
