import { createFileRoute } from "@tanstack/react-router";
import { handleAdminBillingRequest } from "@/server/billing/admin-overview";

export const Route = createFileRoute("/api/admin/billing")({
  server: {
    handlers: { GET: ({ request }) => handleAdminBillingRequest(request) },
  },
});
