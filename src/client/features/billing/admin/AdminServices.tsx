import { useMutation, useQuery } from "@tanstack/react-query";
import {
  getAdminApiBalances,
  inspectAdminWritingModel,
  listAdminWritingModels,
} from "@/serverFunctions/admin-billing";
import { PageSpeedQuota } from "./PageSpeedQuota";
import { OpenAIProjects } from "@/client/features/billing/OpenAIProjects";
import type { AdminBillingOverview } from "@/server/billing/admin-overview";
import { AdminRow, AdminGrid, AdminTable, EmptyRow } from "./AdminTable";
import { usd } from "./format";
export function AdminServices({
  accountId,
  data,
}: {
  accountId?: string;
  data: AdminBillingOverview;
}) {
  return (
    <section className="space-y-4">
      <PageSpeedQuota key={accountId} accountId={accountId} />
      <AdminApiBalances accountId={accountId} costs={data.report.byProvider} />
      <OpenAIProjects
        rows={data.openAIProjects ?? []}
        rate={data.walletRialsPerDollar}
      />
      <AdminWritingModel key={accountId} accountId={accountId} />
    </section>
  );
}

function AdminWritingModel({ accountId }: { accountId?: string }) {
  const models = useQuery({
    queryKey: ["admin-writing-models", accountId],
    queryFn: () => listAdminWritingModels(),
    gcTime: 0,
    retry: false,
  });
  const check = useMutation({ mutationFn: () => inspectAdminWritingModel() });
  const result = check.data;
  const labels = {
    unconfigured: "سرویس نگارش تنظیم نشده است.",
    selected: "این سرویس برای نگارش انتخاب شده است.",
    accessible: "OpenAI دسترسی به مدل را تأیید کرد.",
    rejected: "OpenAI درخواست بررسی مدل را رد کرد.",
    unreachable: "ارتباط سرور با OpenAI برقرار نشد.",
  };
  return (
    <section className="space-y-2 rounded-lg border border-base-300 p-4">
      <h2 className="font-semibold">وضعیت سرویس نگارش مقاله</h2>
      <p className="text-sm">
        نگارش مقاله فقط با OpenAI انجام می‌شود. مدل‌های دیگر برای ابزارهای دیگر
        هستند.
      </p>
      {models.isPending && <p role="status">در حال دریافت مدل‌ها…</p>}
      {models.isError && <p role="alert">فهرست مدل‌ها دریافت نشد.</p>}
      {models.data && (
        <div className="admin-table">
          <AdminGrid
            title="وضعیت سرویس نگارش مقاله"
            columns={["سرویس", "مدل", "وضعیت"]}
          >
            <tbody>
              {models.data.map((row) => (
                <AdminRow key={row.provider}>
                  <td>{row.provider}</td>
                  <td>
                    <bdi>{row.model}</bdi>
                  </td>
                  <td>
                    {row.active ? (
                      <span className="badge badge-success">فعال</span>
                    ) : row.configured ? (
                      "تنظیم‌شده"
                    ) : (
                      "تنظیم نشده"
                    )}
                  </td>
                </AdminRow>
              ))}
            </tbody>
          </AdminGrid>
        </div>
      )}
      <button
        type="button"
        className="btn btn-outline btn-sm"
        disabled={check.isPending}
        onClick={() => check.mutate()}
      >
        {check.isPending ? "در حال بررسی…" : "بررسی اتصال نویسنده"}
      </button>
      {check.isError && <p role="alert">وضعیت سرویس نگارش دریافت نشد.</p>}
      {result && (
        <div role="status">
          {"model" in result && (
            <p dir="ltr" className="text-right">
              {result.provider} / {result.model}
            </p>
          )}
          <p>{labels[result.status]}</p>
          {"httpStatus" in result && result.status === "rejected" && (
            <p dir="ltr" className="text-right">
              HTTP {result.httpStatus}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
function AdminApiBalances({
  accountId,
  costs,
}: {
  accountId?: string;
  costs: { id: string; rawCostUsd: number; calls: number }[];
}) {
  const query = useQuery({
    queryKey: ["admin-api-balances", accountId],
    queryFn: ({ signal }) =>
      getAdminApiBalances({
        signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      }),
    staleTime: 60_000,
    gcTime: 60_000,
    retry: false,
  });
  const statusLabel = {
    available: "دریافت شد",
    unconfigured: "تنظیم نشده",
    unsupported: "تنظیم‌شده · مانده در دسترس نیست",
    unavailable: "دریافت مانده ناموفق",
  };
  const unitLabel = { usd: "دلار", search: "جست‌وجو", credit: "اعتبار" };

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">موجودی سرویس‌ها</h2>
        {query.dataUpdatedAt > 0 && (
          <small>
            آخرین بررسی{" "}
            {new Date(query.dataUpdatedAt).toLocaleString("fa-IR", {
              timeZone: "Asia/Tehran",
            })}{" "}
            تهران
          </small>
        )}
        <button
          className="btn btn-sm btn-outline"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {query.isFetching ? "در حال دریافت…" : "بررسی مانده"}
        </button>
      </div>
      {query.isError && <p role="alert">دریافت ماندهٔ سرویس‌ها انجام نشد.</p>}
      {query.data && !query.isError && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {query.data
            .filter(
              (row) =>
                row.status !== "unconfigured" &&
                (row.status === "available" ||
                  row.status === "unavailable" ||
                  row.name === "OpenAI"),
            )
            .map((row) => (
              <div
                key={row.name}
                className="rounded-xl border border-base-300 p-3 text-sm"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <strong>
                    <bdi>{row.name}</bdi>
                  </strong>
                  {row.status === "available" && row.remaining !== undefined ? (
                    <span
                      className={
                        row.remaining <= 0
                          ? "text-error font-semibold"
                          : "font-semibold"
                      }
                    >
                      {row.remaining.toLocaleString("fa-IR", {
                        maximumFractionDigits: 6,
                      })}{" "}
                      {unitLabel[row.unit]} باقی‌مانده{" "}
                      {row.remaining <= 0 ? " · تمام شده" : ""}
                    </span>
                  ) : row.name === "OpenAI" ? (
                    <a
                      className="link link-primary"
                      href="https://platform.openai.com/settings/organization/billing/overview"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      مشاهدهٔ مانده در OpenAI
                    </a>
                  ) : (
                    <span>مانده در دسترس نیست</span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-5 text-base-content/70">
                  {row.uses}
                </p>
              </div>
            ))}
        </div>
      )}
      <details className="rounded-xl border border-base-300 p-3">
        <summary className="cursor-pointer">
          جزئیات کلیدها، مصرف و هزینه‌ها
        </summary>
        <AdminTable
          title="کلیدها، کاربرد و ماندهٔ سرویس‌ها"
          columns={[
            "سرویس",
            "تنظیمات سرور و محل مصرف",
            "هزینهٔ ثبت‌شده در بازه",
            "مصرف اعلامی سرویس",
            "ماندهٔ سرویس",
            "وضعیت",
          ]}
        >
          <tbody>
            {query.isPending && (
              <EmptyRow columns={6}>در حال دریافت مانده…</EmptyRow>
            )}
            {query.isError && (
              <EmptyRow columns={6}>ماندهٔ سرویس‌ها دریافت نشد.</EmptyRow>
            )}
            {!query.isError &&
              query.data?.map((row) => {
                const local = costs.find(
                  (c) =>
                    c.id.toLowerCase() ===
                    (row.name === "سرویس ایران"
                      ? "iran-playwright"
                      : row.name.toLowerCase()),
                );
                const format = (value: number | undefined) =>
                  value == null
                    ? "—"
                    : `${value.toLocaleString("fa-IR", { maximumFractionDigits: 6 })} ${unitLabel[row.unit]}`;
                return (
                  <AdminRow key={row.name}>
                    <td className="font-medium">{row.name}</td>
                    <td>
                      <p>{row.uses}</p>
                      <ul
                        className="mt-1 text-xs text-base-content/65"
                        dir="ltr"
                      >
                        {row.keys.map((key) => (
                          <li key={key}>
                            <code>{key}</code>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td>
                      {local ? (
                        <>
                          <bdi dir="ltr">{usd(local.rawCostUsd)}</bdi>
                          <p className="text-xs">
                            {local.calls.toLocaleString("fa-IR")} ثبت
                          </p>
                        </>
                      ) : row.name.startsWith("SerpApi ·") ? (
                        "در جمع SerpApi"
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      {format(
                        row.status === "available" ? row.used : undefined,
                      )}
                    </td>
                    <td>
                      {row.status === "available" && row.remaining === 0 ? (
                        <span className="badge badge-error">تمام شده</span>
                      ) : (
                        format(
                          row.status === "available"
                            ? row.remaining
                            : undefined,
                        )
                      )}
                      {row.name === "OpenAI" &&
                        row.status !== "unconfigured" && (
                          <a
                            href="https://platform.openai.com/settings/organization/billing/overview"
                            className="link link-primary block"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            مشاهده در OpenAI
                          </a>
                        )}
                    </td>
                    <td>
                      <div>{statusLabel[row.status]}</div>
                      <div className="text-xs text-base-content/65">
                        {row.scope}
                      </div>
                    </td>
                  </AdminRow>
                );
              })}
          </tbody>
        </AdminTable>
      </details>
    </>
  );
}
