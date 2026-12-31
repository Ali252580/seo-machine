import { useState } from "react";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import { matchesUsage } from "@/shared/adminUsage";
import { formatPersianDate } from "@/shared/format";
import { featureLabel, deviceLabel } from "@/shared/billingLabels";
const fa = (n: number) => n.toLocaleString("fa-IR");
const size = 25;
export function CustomerUsage({
  rows,
  org,
}: {
  rows: DirectoryResult["usage"];
  org: boolean;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const filtered = query.trim()
    ? rows.filter((row) => matchesUsage(row, query))
    : rows;
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const index = Math.min(page, pages - 1);
  const sum = filtered.reduce((total, r) => total + r.chargedCredits, 0);
  return (
    <section className="rounded-xl border border-base-300 p-4 bg-base-100 space-y-3 text-sm wrap-anywhere">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <h3 className="font-bold">
          {org ? "مصرف سازمان" : "مصرف شخصی"} · {fa(filtered.length)} درخواست ·{" "}
          {fa(sum)} اعتبار
        </h3>
        <input
          type="search"
          aria-label="جست‌وجو در مصرف پرونده"
          placeholder="پروژه، خدمت یا شناسهٔ مصرف"
          className="input input-sm w-full sm:max-w-xs"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
      </div>
      {pages > 1 && (
        <div className="flex gap-3 items-center">
          <button
            className="btn btn-sm min-h-10"
            disabled={!index}
            onClick={() => setPage(index - 1)}
          >
            قبلی
          </button>
          <span aria-live="polite">
            صفحهٔ {fa(index + 1)} از {fa(pages)}
          </span>
          <button
            className="btn btn-sm min-h-10"
            disabled={index === pages - 1}
            onClick={() => setPage(index + 1)}
          >
            بعدی
          </button>
        </div>
      )}
      {!filtered.length && <p>مصرفی با این مشخصات پیدا نشد.</p>}
      {filtered.slice(index * size, (index + 1) * size).map((r) => (
        <details key={r.id} className="border-t border-base-200 pt-2">
          <summary className="cursor-pointer leading-7">
            <strong>{featureLabel(r.feature)}</strong> ·{" "}
            <bdi>{r.projectName ?? "بدون پروژه"}</bdi> · {fa(r.chargedCredits)}{" "}
            اعتبار ·{" "}
            {formatPersianDate(r.createdAt, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </summary>
          <p className="py-2">
            <bdi>{r.organizationName}</bdi> · <bdi>{r.userEmail}</bdi> ·{" "}
            <bdi>{featureLabel(r.provider)}</bdi> {deviceLabel(r.device)}
          </p>
          <p>
            شناسهٔ مصرف <bdi className="select-all">{r.id}</bdi>
          </p>
        </details>
      ))}
    </section>
  );
}
