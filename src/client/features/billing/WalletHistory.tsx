import { deviceLabel } from "@/shared/billingLabels";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { myWalletHistory } from "@/serverFunctions/billing";
import { cell } from "@/shared/adminUsage";
import { featureLabel } from "./admin/format";

type Cursor = { at: string; id: string; source: number };
const boundary = ({ at, id, source }: Cursor) => ({ at, id, source });
export function WalletHistory({
  organizationId,
  manager,
  stamp,
}: {
  organizationId: string;
  manager: boolean;
  stamp: string;
}) {
  const [days, setDays] = useState<7 | 30 | 90>(30),
    [filter, setFilter] = useState(""),
    [trail, setTrail] = useState<Cursor[]>([]);
  const page = trail.length,
    cursor = trail.at(-1);
  const history = useQuery({
    queryKey: [
      "billing-account",
      "history",
      organizationId,
      stamp,
      days,
      manager,
      cursor,
      filter,
    ],
    queryFn: () =>
      myWalletHistory({
        data: { organizationId, days, cursor, search: filter, asOf: stamp },
      }),
    gcTime: 0,
  });
  const rows = history.data ?? [];
  const [exporting, setExporting] = useState(false),
    [error, setError] = useState(false);
  async function download() {
    setExporting(true);
    setError(false);
    try {
      const all: typeof rows = [];
      let next: Cursor | undefined;
      for (;;) {
        const batch = await myWalletHistory({
          data: {
            organizationId,
            days,
            cursor: next,
            search: filter,
            asOf: stamp,
          },
        });
        all.push(...batch.slice(0, 25));
        if (batch.length <= 25) break;
        next = boundary(batch[24]);
      }
      const csv = [
        [
          "شناسه",
          "زمان UTC",
          "پروژه",
          "خدمت",
          "تغییر اعتبار",
          "موجودی بعد",
          "ارائه‌دهنده",
          "دستگاه",
        ],
        ...all.map((r) => [
          r.id,
          r.at,
          r.projectName,
          featureLabel(r.service),
          r.amount,
          r.after,
          featureLabel(r.provider),
          deviceLabel(r.device),
        ]),
      ]
        .map((row) => row.map(cell).join(","))
        .join("\r\n");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
      );
      link.download = "wallet.csv";
      link.click();
      URL.revokeObjectURL(link.href);
    } catch {
      setError(true);
    } finally {
      setExporting(false);
    }
  }
  return (
    <section className="rounded-2xl border border-base-300 p-4 space-y-3">
      <h2 className="font-bold">{manager ? "گردش اعتبار اکانت" : "مصرف من"}</h2>
      <div className="flex flex-wrap gap-2">
        <select
          className="select select-sm w-auto"
          aria-label="بازهٔ گردش"
          value={days}
          onChange={(e) => {
            setTrail([]);
            setDays(
              e.target.value === "7" ? 7 : e.target.value === "90" ? 90 : 30,
            );
          }}
        >
          {[7, 30, 90].map((n) => (
            <option key={n} value={n}>
              {n.toLocaleString("fa")} روز اخیر
            </option>
          ))}
        </select>
        <input
          className="input input-sm flex-1 min-w-36"
          placeholder="پروژه، خدمت یا شناسهٔ رسید"
          aria-label="جست‌وجوی گردش"
          value={filter}
          onChange={(e) => {
            setTrail([]);
            setFilter(e.target.value);
          }}
        />
        {manager && (
          <button
            className="btn btn-sm"
            onClick={download}
            disabled={exporting || !rows.length}
          >
            خروجی CSV
          </button>
        )}
      </div>
      {error && <p role="alert">دریافت خروجی انجام نشد.</p>}
      {history.isPending ? (
        <p>در حال دریافت…</p>
      ) : history.isError ? (
        <p role="alert">گردش اعتبار دریافت نشد.</p>
      ) : !rows.length ? (
        <p>گردشی پیدا نشد.</p>
      ) : null}
      {rows.slice(0, 25).map((r) => (
        <details
          key={r.id + r.service}
          className="border-t border-base-200 pt-2 text-sm"
        >
          <summary className="cursor-pointer">
            <bdi>{featureLabel(r.service)}</bdi> · {r.projectName ?? "اکانت"} ·{" "}
            <bdi dir="ltr" className="font-bold">
              {r.amount.toLocaleString("fa", { signDisplay: "exceptZero" })}
            </bdi>{" "}
            اعتبار
          </summary>
          <p>
            {new Date(r.at).toLocaleString("fa-IR", {
              timeZone: "Asia/Tehran",
            })}{" "}
            تهران{" "}
            {manager &&
              " · مانده " + (r.after?.toLocaleString("fa") ?? "نامشخص")}
          </p>
          {r.service === "speed" && (
            <p>
              {featureLabel(r.provider)} {deviceLabel(r.device)}
            </p>
          )}
          {r.tariff && (
            <p>
              تعرفه{" "}
              {r.tariff === "speed-1-v1"
                ? "یک اعتبار برای بررسی موفق سرعت"
                : "هزینهٔ پایه با ضریب ۱٫۲۸، گردکردن تا پنج رقم اعشار دلار، سپس رو به بالا به اعتبار"}{" "}
              {r.service !== "speed" && <> · {featureLabel(r.provider)}</>}
            </p>
          )}
          {r.estimated != null && (
            <p>
              برآورد {r.estimated.toLocaleString("fa")} اعتبار · اختلاف با کسر
              واقعی {(Math.abs(r.amount) - r.estimated).toLocaleString("fa")}
            </p>
          )}
          <code className="select-all wrap-anywhere">{r.id}</code>
        </details>
      ))}
      {(page > 0 || rows.length > 25) && (
        <div className="flex gap-2">
          <button
            className="btn btn-sm"
            disabled={!page}
            onClick={() => setTrail(trail.slice(0, -1))}
          >
            قبلی
          </button>
          <button
            className="btn btn-sm"
            disabled={rows.length <= 25}
            onClick={() => setTrail([...trail, boundary(rows[24])])}
          >
            بعدی
          </button>
        </div>
      )}
    </section>
  );
}
