import { createFileRoute } from "@tanstack/react-router";
import { AdminBillingPage } from "@/client/features/billing/admin/AdminPage";
export const Route = createFileRoute("/_app/admin/users/$id")({
  component: AdminBillingPage,
});
