import { createFileRoute } from "@tanstack/react-router";
import { Editor } from "../../../../../features/cms/Cms";

export const Route = createFileRoute("/dashboard/_owner/vlog/$id/edit")({
  component: Editor,
});
