import { createFileRoute } from "@tanstack/react-router";
import { DayDetail } from "../../../features/attendance/Ledger";

export const Route = createFileRoute("/dashboard/ledger/$id")({
  component: DayDetail,
});
