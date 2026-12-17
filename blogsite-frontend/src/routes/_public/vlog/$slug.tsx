import { createFileRoute } from "@tanstack/react-router";
import { Article } from "../../../features/vlog/Public";

export const Route = createFileRoute("/_public/vlog/$slug")({
  component: Article,
});
