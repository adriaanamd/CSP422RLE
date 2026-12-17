import { createFileRoute } from "@tanstack/react-router";
import { Analytics } from "../../../../../features/cms/Cms";

export const Route = createFileRoute("/dashboard/_owner/vlog/$id/analytics")({
  component: Analytics,
});
