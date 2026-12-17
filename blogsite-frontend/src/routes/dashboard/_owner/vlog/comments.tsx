import { createFileRoute } from "@tanstack/react-router";
import { Comments } from "../../../../features/cms/Cms";

export const Route = createFileRoute("/dashboard/_owner/vlog/comments")({
  component: Comments,
});
