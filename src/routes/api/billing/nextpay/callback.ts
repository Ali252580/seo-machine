import { createFileRoute } from "@tanstack/react-router";
import {
  verifyNextPayTopup,
  verifyZarinpalTopup,
} from "@/server/billing/payments";

export const Route = createFileRoute("/api/billing/nextpay/callback")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const url = new URL(request.url);
        if (url.searchParams.get("provider") === "zarinpal") {
          const authority = url.searchParams.get("Authority");
          let success = false;
          if (authority && url.searchParams.get("Status") === "OK") {
            try {
              success = await verifyZarinpalTopup(authority);
            } catch (error) {
              console.error(
                "[billing] Zarinpal verification unavailable",
                error,
              );
              return new Response(
                "تأیید پرداخت موقتاً در دسترس نیست. این صفحه را دوباره بارگذاری کنید.",
                {
                  status: 503,
                  headers: {
                    "Content-Type": "text/plain; charset=utf-8",
                    "Cache-Control": "no-store",
                  },
                },
              );
            }
          }
          return Response.redirect(
            new URL(`/billing?payment=${success ? "success" : "failed"}`, url),
            302,
          );
        }
        const transId =
          url.searchParams.get("trans_id") ??
          url.searchParams.get("id_trans") ??
          "";
        const success = transId ? await verifyNextPayTopup(transId) : false;
        return Response.redirect(
          new URL(`/billing?payment=${success ? "success" : "failed"}`, url),
          302,
        );
      },
    },
  },
});
