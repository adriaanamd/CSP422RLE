import { createFileRoute } from "@tanstack/react-router";
import { Login } from "../../features/auth/Auth";

export const Route = createFileRoute("/_public/login")({
  component: Login,
});
