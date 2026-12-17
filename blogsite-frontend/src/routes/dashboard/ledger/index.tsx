import { createFileRoute } from "@tanstack/react-router";
import { Ledger } from "../../../features/attendance/Ledger";

export const Route = createFileRoute("/dashboard/ledger/")({
  component: Ledger,
});
