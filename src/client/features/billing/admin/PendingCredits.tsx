import { useMutation, useQuery } from "@tanstack/react-query";
import { pendingCredits, reviewCredit } from "@/serverFunctions/admin-billing";
import { creditKinds } from "@/shared/creditRequest";
export function PendingCredits({ refresh }: { refresh: () => void }) {
  const requests = useQuery({
    queryKey: ["pending-credits"],
    queryFn: () => pendingCredits(),
    gcTime: 0,
  });
  const decide = useMutation({
    mutationFn: (data: { id: string; reason: string; approve: boolean }) =>
      reviewCredit({ data }),
    onSuccess: () => {
      void requests.refetch();
      refresh();
    },
  });
  if (requests.isError) return <p role="alert">صف تأیید شارژ دریافت نشد.</p>;
  if (!requests.data?.length) return null;
  return (
    <section className="grid gap-3">
      <h2>درخواست‌های شارژ · اعتبار درخواست ۲۴ ساعت</h2>
      {requests.data.map((r) => (
        <article className="p-3 border rounded-xl wrap-anywhere" key={r.id}>
          <b>
            {r.name} · <bdi>{r.organizationId}</bdi>
          </b>
          <p>
            {creditKinds[r.kind]} · {r.amount} {r.currency} · {r.reference} ·{" "}
            {r.reason}
          </p>
          <p>
            درخواست‌کننده {r.actor} · از {r.expectedBalance} به {r.result}{" "}
            اعتبار {r.expectedRate && " · نرخ " + r.expectedRate}
          </p>
          {[true, false].map((approve) => (
            <button
              key={String(approve)}
              className="btn btn-sm m-1"
              disabled={decide.isPending}
              onClick={() => {
                const reason = window.prompt(
                  "دلیل تصمیم برای " + r.name + " · " + r.organizationId,
                );
                if (reason) decide.mutate({ id: r.id, approve, reason });
              }}
            >
              {approve ? "تأیید شارژ" : "رد درخواست"}
            </button>
          ))}
        </article>
      ))}
      {decide.isError && (
        <p role="alert">
          درخواست قابل ثبت نیست. مدیر دیگری باید درخواست را با نرخ و موجودی فعلی
          بررسی کند.
        </p>
      )}
    </section>
  );
}
