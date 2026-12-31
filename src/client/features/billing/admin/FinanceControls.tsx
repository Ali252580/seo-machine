import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  getCreditPolicy,
  saveCreditPolicy,
  applyReversal,
  reviewReversal,
  readFinance,
} from "@/serverFunctions/finance";
import { exportPayments } from "./paymentExport";
import type { StaffView } from "@/server/billing/staff-view";
const input = "input input-sm w-full";
export function CreditPolicy({ refresh }: { refresh: () => void }) {
  const policy = useQuery({
    queryKey: ["owner-credit-policy"],
    queryFn: () => getCreditPolicy(),
    gcTime: 0,
  });
  function updated() {
    void policy.refetch();
    refresh();
  }
  const save = useMutation({
    mutationFn: (data: { limit: number; reason: string }) =>
      saveCreditPolicy({ data }),
    onSuccess: updated,
  });
  const review = useMutation({
    mutationFn: (data: { id: string; reason: string; approve: boolean }) =>
      reviewReversal({ data }),
    onSuccess: updated,
  });
  if (!policy.data)
    return policy.isError ? <p role="alert">سیاست مالی دریافت نشد.</p> : null;
  return (
    <section className="space-y-2 text-sm">
      <details className="rounded-xl bg-base-100 border border-base-300 p-3">
        <summary className="cursor-pointer">
          تأیید دو نفره ·{" "}
          {policy.data.limit
            ? "از " + policy.data.limit.toLocaleString("fa") + " اعتبار"
            : "برای همهٔ درخواست‌های کارشناس مالی"}
        </summary>
        <p>
          مبالغ برابر یا بالاتر از این سقف برای مالک هم تأیید مدیر دیگر
          می‌خواهند. محدودیت سخت‌گیرانه‌تر سرور حفظ می‌شود.
        </p>
        <form
          className="grid gap-2 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            if (window.confirm("سقف تأیید تغییر کند؟"))
              save.mutate({
                limit: Number(form.get("limit")),
                reason: field(form, "reason"),
              });
          }}
        >
          <input
            className={input}
            type="number"
            name="limit"
            aria-label="سقف اعتبار"
            min={1}
            required
            placeholder="تعداد اعتبار"
          />
          <input
            className={input}
            name="reason"
            aria-label="دلیل تغییر سقف"
            minLength={3}
            required
            placeholder="دلیل تغییر"
          />
          <button className="btn btn-sm" disabled={save.isPending}>
            ثبت سقف
          </button>
        </form>
        {save.isSuccess && <p role="status">سقف مؤثر به‌روز شد.</p>}
      </details>
      {policy.data.queue.map((r) => (
        <article className="rounded-xl border p-3 wrap-anywhere" key={r.id}>
          <strong>
            برگشت اعتبار · {r.name} · {r.org}
          </strong>
          <p>
            رسید {r.paymentId} · سند {r.reference} · درخواست {r.actor} ·{" "}
            {r.reason}
          </p>
          <p>
            از {r.before.toLocaleString("fa")} به{" "}
            {(r.before - r.amount).toLocaleString("fa")} اعتبار
          </p>
          {[true, false].map((approve) => (
            <button
              type="button"
              className="btn btn-sm m-1"
              key={String(approve)}
              disabled={review.isPending}
              onClick={() => {
                const reason = window.prompt("دلیل تصمیم برای " + r.org);
                if (reason) review.mutate({ id: r.id, reason, approve });
              }}
            >
              {approve ? "تأیید کسر اعتبار" : "رد درخواست"}
            </button>
          ))}
        </article>
      ))}
      {(save.isError || review.isError) && (
        <p role="alert">
          تغییر انجام نشد. دسترسی، دلیل و موجودی را بررسی کنید.
        </p>
      )}
    </section>
  );
}
export function FinanceReview({
  data,
}: {
  data: Extract<StaffView, { staff: "finance" }>;
}) {
  const [range, setRange] = useState(data.range),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(0);
  const q = useQuery({
    queryKey: ["staff-finance", range, search],
    queryFn: () => readFinance({ data: { range, search } }),
    gcTime: 0,
  });
  const req = useMutation({
    mutationFn: (payload: Parameters<typeof applyReversal>[0]["data"]) =>
      applyReversal({ data: payload }),
  });
  const rows = q.data?.orders ?? [];
  return (
    <details className="rounded-xl border bg-base-100 p-3">
      <summary className="cursor-pointer font-bold">
        رسیدها و تطبیق مالی
      </summary>
      <form
        className="grid sm:grid-cols-4 gap-2 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setPage(0);
          setRange({
            from: field(form, "from"),
            to: field(form, "to"),
          });
          setSearch(field(form, "q"));
        }}
      >
        <input
          className={input}
          type="date"
          name="from"
          aria-label="ابتدای بازه"
          defaultValue={range.from}
        />
        <input
          className={input}
          type="date"
          name="to"
          aria-label="انتهای بازه"
          defaultValue={range.to}
        />
        <input
          name="q"
          className={input}
          aria-label="جست‌وجوی رسید"
          placeholder="شناسه، روش یا وضعیت"
        />
        <button className="btn btn-sm">بررسی</button>
      </form>
      {q.isError && <p role="alert">دریافت گزارش انجام نشد.</p>}
      <p>
        ماندهٔ نامشخص یا دارای اختلاف ·{" "}
        {q.data?.balances
          .filter((r) => r.difference !== 0)
          .length.toLocaleString("fa") ?? "—"}
      </p>
      {q.data?.balances
        .filter((r) => r.difference !== 0)
        .map((r) => (
          <p key={r.id}>
            {r.id} · {r.difference?.toLocaleString("fa") ?? "نامشخص"}
          </p>
        ))}
      <button
        className="btn btn-outline btn-sm"
        disabled={!rows.length}
        onClick={() => exportPayments(rows)}
      >
        خروجی CSV رسیدها
      </button>
      {rows.slice(page * 25, page * 25 + 25).map((r) => (
        <details
          key={r.id}
          className="border-t border-base-200 py-2 wrap-anywhere"
        >
          <summary>
            {data.wallets.find((w) => w.id === r.organizationId)?.name} ·{" "}
            {r.organizationId.slice(-8)} ·{" "}
            {r.amountCredits.toLocaleString("fa")} اعتبار ·{" "}
            {r.refundedAt
              ? "برگشت شده"
              : r.status === "credited"
                ? "شارژ شده"
                : r.status === "failed"
                  ? "ناموفق"
                  : "در انتظار"}
          </summary>
          <p>
            رسید {r.id} · مرجع {r.maskedRef ?? "—"} · {r.provider} ·{" "}
            {r.amountIrt?.toLocaleString("fa") ?? "—"} تومان
          </p>
          {r.entryId && !r.refundedAt && r.before != null && (
            <form
              className="grid gap-2 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                if (
                  r.before != null &&
                  window.confirm(
                    "درخواست برگشت کامل " +
                      r.amountCredits +
                      " اعتبار برای " +
                      r.organizationId +
                      " ثبت شود؟ این کار فقط برای ثبت بازپرداخت انجام‌شده در خارج از برنامه است.",
                  )
                )
                  req.mutate({
                    id: crypto.randomUUID(),
                    org: r.organizationId,
                    paymentId: r.id,
                    before: r.before,
                    reason: field(form, "reason"),
                    reference: field(form, "reference"),
                  });
              }}
            >
              <input
                name="reference"
                aria-label="شماره سند بازپرداخت"
                placeholder="شماره سند بازپرداخت"
                className={input}
                required
                minLength={4}
              />
              <input
                className={input}
                name="reason"
                aria-label="دلیل برگشت"
                placeholder="دلیل برگشت"
                required
                minLength={3}
              />
              <button className="btn btn-sm" disabled={req.isPending}>
                درخواست برگشت اعتبار
              </button>
            </form>
          )}
        </details>
      ))}
      {rows.length > 25 && (
        <>
          <button
            className="btn btn-sm"
            disabled={!page}
            onClick={() => setPage(page - 1)}
          >
            قبلی
          </button>
          <button
            className="btn btn-sm"
            disabled={page * 25 + 25 >= rows.length}
            onClick={() => setPage(page + 1)}
          >
            بعدی
          </button>
        </>
      )}
      {req.isSuccess && (
        <p role="status">درخواست در انتظار تأیید مستقل مالک است.</p>
      )}
      {req.isError && (
        <p role="alert">
          ثبت درخواست ممکن نبود. مانده و شمارهٔ سند را بررسی کنید.
        </p>
      )}
    </details>
  );
}

function field(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === "string" ? value : "";
}
