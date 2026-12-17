import { createFileRoute } from "@tanstack/react-router";
import Audit from "../../../features/audit/Audit";

export const Route = createFileRoute("/dashboard/_owner/audit")({
  component: Audit,
});
