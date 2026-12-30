import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChartNoAxesCombined } from "lucide-react";
import { createSearchSnapshot } from "@/serverFunctions/reports";
import { reportsQueryKey } from "./shared";
import { getStandardErrorMessage } from "@/client/lib/error-messages";

export function SearchSnapshotCard({ projectId }: { projectId: string }) {
  const [days, setDays] = useState<7 | 28>(28);
  const [country, setCountry] = useState<"all" | "irn">("irn");
  const cache = useQueryClient();
  const create = useMutation({
    mutationFn: () =>
      createSearchSnapshot({ data: { projectId, days, country } }),
    onSuccess: (result) => {
      if (result.state === "created" || result.state === "existing")
        void cache.invalidateQueries({ queryKey: reportsQueryKey(projectId) });
    },
  });
  const result = create.data;
  return (
    <section
      aria-labelledby="snapshot-heading"
      className="space-y-4 rounded-box border border-primary/25 bg-base-100 p-4 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <ChartNoAxesCombined aria-hidden="true" className="size-5" />
        </span>
        <div>
          <h2 id="snapshot-heading" className="font-semibold">
            گزارش عملکرد جست‌وجوی گوگل
          </h2>
        </div>
      </div>
      <form
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!create.isPending) create.mutate();
        }}
      >
        <label className="grid gap-1 text-sm">
          بازهٔ گزارش
          <select
            className="select select-bordered w-full min-w-0 min-h-11"
            value={days}
            disabled={create.isPending}
            onChange={(e) => {
              setDays(e.target.value === "7" ? 7 : 28);
              create.reset();
            }}
          >
            <option value="7">۷ روز</option>
            <option value="28">۲۸ روز</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          کشور جست‌وجو
          <select
            className="select select-bordered w-full min-w-0 min-h-11"
            value={country}
            disabled={create.isPending}
            onChange={(event) => {
              setCountry(event.target.value === "irn" ? "irn" : "all");
              create.reset();
            }}
          >
            <option value="all">همهٔ کشورها</option>
            <option value="irn">ایران</option>
          </select>
        </label>
        <button
          className="btn btn-primary min-h-11 sm:max-lg:col-span-2"
          type="submit"
          disabled={create.isPending}
        >
          {create.isPending && (
            <span className="loading loading-spinner loading-xs" aria-hidden />
          )}
          {create.isPending ? "در حال دریافت داده‌ها…" : "ساخت گزارش"}
        </button>
      </form>
      <p className="text-xs leading-6 text-base-content/70">
        گزارش تا سه روز پیش را پوشش می‌دهد و پس از ساخت خصوصی می‌ماند.
      </p>
      <div
        aria-live="polite"
        aria-atomic="true"
        className="empty:hidden rounded-lg bg-base-200 p-3 text-sm leading-7"
      >
        {create.isPending ? (
          "در حال مقایسهٔ دو دوره در سرچ کنسول…"
        ) : create.isError ? (
          getStandardErrorMessage(
            create.error,
            "ساخت گزارش انجام نشد. دوباره تلاش کنید.",
          )
        ) : result?.state === "empty" ? (
          "برای بازهٔ انتخابی داده‌ای از گوگل دریافت نشد. بازهٔ دیگری را امتحان کنید. گزارشی ذخیره نشد."
        ) : result?.state === "connect" ? (
          <>
            برای دریافت داده، اتصال این پروژه به سرچ کنسول را بررسی کنید.{" "}
            <Link
              className="link"
              to="/p/$projectId/settings/integrations"
              params={{ projectId }}
            >
              تنظیمات اتصال گوگل
            </Link>
          </>
        ) : (
          result && (
            <>
              {" "}
              {result.state === "existing"
                ? "گزارش این بازه و کشور قبلاً ذخیره شده است."
                : "گزارش ذخیره شد."}{" "}
              <Link
                className="link link-primary font-semibold"
                to="/p/$projectId/reports/$reportId"
                params={{ projectId, reportId: result.reportId }}
              >
                مشاهدهٔ گزارش
              </Link>
            </>
          )
        )}
      </div>
    </section>
  );
}
