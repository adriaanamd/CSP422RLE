import { createFileRoute } from "@tanstack/react-router";
import Invitation from "../../../../features/adviser/Invitation";

export const Route = createFileRoute("/dashboard/_owner/settings/adviser")({
  component: Invitation,
});
