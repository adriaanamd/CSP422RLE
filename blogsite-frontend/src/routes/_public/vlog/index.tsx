import { createFileRoute } from "@tanstack/react-router";
import { Vlog } from "../../../features/vlog/Public";

export const Route = createFileRoute("/_public/vlog/")({
  component: Vlog,
});
