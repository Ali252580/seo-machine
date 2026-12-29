import { createFileRoute } from "@tanstack/react-router";
import { AdminBillingPage } from "@/client/features/billing/admin/AdminPage";
export const Route = createFileRoute("/_app/admin/organizations/$id")({
  component: AdminBillingPage,
});
