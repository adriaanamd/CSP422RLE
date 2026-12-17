import { createFileRoute } from "@tanstack/react-router";
import { Cms } from "../../../../features/cms/Cms";

export const Route = createFileRoute("/dashboard/_owner/vlog/")({
  component: Cms,
});
