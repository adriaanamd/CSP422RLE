import { createFileRoute } from "@tanstack/react-router";
import { Account } from "../../../features/company/Settings";

export const Route = createFileRoute("/dashboard/settings/account")({
  component: Account,
});
