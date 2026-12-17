import { createFileRoute } from "@tanstack/react-router";
import { Register } from "../../features/auth/Auth";

export const Route = createFileRoute("/_public/register")({
  component: Register,
});
