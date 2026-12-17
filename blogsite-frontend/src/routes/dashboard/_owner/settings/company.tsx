import { createFileRoute } from "@tanstack/react-router";
import { Company } from "../../../../features/company/Settings";

export const Route = createFileRoute("/dashboard/_owner/settings/company")({
  component: Company,
});
