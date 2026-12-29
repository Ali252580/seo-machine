import { Export } from "./Export";
import { Tools } from "./Tools";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import { formatPersianDate } from "@/shared/format";
import {
  visibilityProfile,
  previewVisibility,
  readVisibility,
  runVisibility,
} from "@/serverFunctions/visibility";
import { ProfileForm, type Data } from "./Profile";
import { AccessHelp } from "./AccessHelp";
import { Cards, Findings, Evidence } from "./Findings";
import { guidance } from "@/shared/visibility/messages";
import type { Report } from "@/server/features/visibility/audits";
const date = (v: string) =>
  formatPersianDate(v, { dateStyle: "medium", timeStyle: "short" });
export function Visibility({ projectId }: { projectId: string }) {
  const { data: session } = useSession();
  const account = session?.user.id;
  const profile = useQuery({
    queryKey: ["av", projectId, account],
    queryFn: () => visibilityProfile({ data: { projectId } }),
    gcTime: 0,
    retry: false,
  });
  return (
    <main
      dir="rtl"
      data-ph-mask=""
      className="mx-auto max-w-6xl w-full overflow-auto space-y-5 px-4 py-6"
    >
      <h1 className="text-xl font-bold">معرفی سایت به هوش مصنوعی</h1>
      <p>
        این بررسی آمادگی صفحات را می‌سنجد. مجوز robots حضور خزنده، ایندکس یا
        معرفی در پاسخ‌ها را تضمین نمی‌کند. پایش پاسخ و ارسال مستقیم غیرفعال است.
      </p>
      {profile.isPending ? (
        <p role="status">بررسی دسترسی…</p>
      ) : profile.isError ? (
        <p role="alert">
          دریافت پروژه ممکن نشد. فعال بودن قابلیت، مجوز و اتصال سرچ کنسول دامنه
          را بررسی کنید.
        </p>
      ) : (
        <div
          key={
            account + projectId + profile.data.host + profile.data.current?.id
          }
          className="space-y-4"
        >
          <p>
            دامنهٔ تأییدشده · <bdi dir="ltr">{profile.data.host}</bdi> · موقعیت
            تأیید نشده
          </p>
          {!profile.data.manage && (
            <p>فقط مشاهده · ویرایش و خروجی در اختیار مدیر پروژه است.</p>
          )}
          <ProfileForm
            data={profile.data}
            projectId={projectId}
            onSaved={() => void profile.refetch()}
          />
          {profile.data.current ? (
            <Workspace
              projectId={projectId}
              data={profile.data}
              account={account}
            />
          ) : (
            <Cards />
          )}
        </div>
      )}
    </main>
  );
}
function Workspace({
  projectId,
  data,
  account,
}: {
  projectId: string;
  data: Data;
  account?: string;
}) {
  const profile = data.current!;
  const [id, select] = useState("");
  const key = ["av", projectId, account, profile.id];
  const preview = useQuery({
    queryKey: [...key, "preview"],
    queryFn: () => previewVisibility({ data: { projectId } }),
    gcTime: 0,
    retry: false,
  });
  const latest = preview.data?.latest;
  const previous = preview.data?.previous ?? [];
  const selected = id || previous[0]?.id;
  const record = useQuery({
    queryKey: [...key, "report", selected],
    queryFn: () => readVisibility({ data: { projectId, id: selected } }),
    enabled: !!selected,
    gcTime: 0,
    retry: false,
  });
  const audit = useMutation({
    mutationFn: async () => {
      if (!latest) throw Error("NOT_FOUND");
      return runVisibility({
        data: {
          projectId,
          id: latest.id,
          profileId: profile.id,
          key: crypto.randomUUID(),
        },
      });
    },
    onSuccess: async (result) => {
      select(result.id);
      await preview.refetch();
    },
  });
  const report = record.isError ? undefined : record.data;
  return (
    <>
      {preview.isError || record.isError || audit.isError ? (
        <p role="alert">
          ممیزی در دسترس نیست. دسترسی، نسخهٔ برند و وضعیت سرویس را بررسی کنید.
        </p>
      ) : null}
      <section className="rounded-xl border border-base-300 p-4 space-y-3">
        <h2 className="font-bold">بررسی آمادگی سایت</h2>
        {preview.isPending && <p>در حال دریافت نمونه…</p>}
        {preview.data?.status === "running" && (
          <p>خزش فنی هنوز در حال اجراست.</p>
        )}
        {preview.data?.status === "failed" && (
          <p>آخرین خزش ناموفق بود. نتیجهٔ جدیدی از آن ساخته نمی‌شود.</p>
        )}
        {latest ? (
          <>
            <details>
              <summary className="cursor-pointer">
                پیش‌نمایش {latest.urls.length.toLocaleString("fa-IR")} صفحه ·{" "}
                {date(latest.at)}
              </summary>
              {latest.urls.map((url) => (
                <p key={url} className="break-all" dir="ltr">
                  {url}
                </p>
              ))}
            </details>
            {Date.now() - Date.parse(latest.at) > 7 * 86400000 && (
              <p className="text-warning">دادهٔ خزش قدیمی است.</p>
            )}
            {data.manage && (
              <button
                className="btn btn-primary"
                disabled={audit.isPending}
                onClick={() => audit.mutate()}
              >
                {audit.isPending
                  ? "در حال بررسی…"
                  : report
                    ? "بررسی دوباره"
                    : "بررسی آمادگی سایت"}
              </button>
            )}
          </>
        ) : (
          preview.data && <p>خزش کامل برای این دامنه موجود نیست.</p>
        )}
        <a
          className="link mx-2"
          href={"/p/" + encodeURIComponent(projectId) + "/audit"}
        >
          ممیزی فنی برای خزش تازه
        </a>
        <p className="text-sm">
          بررسی از دادهٔ ذخیره‌شده · بدون مصرف اعتبار یا درخواست خارجی. برای
          اثبات رفع خطا، خزش تازه لازم است.
        </p>
      </section>
      {previous.length > 0 && (
        <label>
          تاریخچهٔ ممیزی{" "}
          <select
            className="select"
            value={selected}
            onChange={(e) => select(e.target.value)}
          >
            {previous.map((r) => (
              <option key={r.id} value={r.id}>
                {date(r.at)} · نسخهٔ {r.version}
              </option>
            ))}
          </select>
        </label>
      )}
      {report && <Barrier report={report} />}
      <h2 className="font-bold">معرفی و دسترسی</h2>
      <Cards report={report} />
      {report && (
        <>
          <p>
            خزندهٔ پروژه · مجاز {report.access["OpenSEO-Audit"].allowed} · مسدود{" "}
            {report.access["OpenSEO-Audit"].blocked} · نامشخص{" "}
            {report.access["OpenSEO-Audit"].unknown}
          </p>
          {report.profile !== profile.id && (
            <p>این گزارش متعلق به نسخهٔ قبلی برند است.</p>
          )}
          {report.urls.join() !== latest?.urls.join() && (
            <p>نمونه با آخرین خزش تفاوت دارد.</p>
          )}
          {report.conflicts.length > 0 && (
            <p role="alert">
              تعارض شناسهٔ @id · شناسهٔ موجود را پیش از ساخت Schema یکسان کنید.
            </p>
          )}
          {report.profile === profile.id && data.manage && (
            <Tools
              key={"tools-" + selected}
              id={selected}
              projectId={projectId}
            />
          )}
          <AccessHelp report={report} />
          <Findings
            key={"findings-" + selected}
            report={report}
            download={
              data.manage
                ? (filters) => (
                    <Export
                      filters={filters}
                      id={selected}
                      projectId={projectId}
                    />
                  )
                : undefined
            }
          />
        </>
      )}
    </>
  );
}
function Barrier({ report }: { report: Report }) {
  const rows = report.runs.flatMap((r) =>
    r.rows.map((row) => ({ row, agent: r.agent })),
  );
  const issue =
    rows.find((i) => i.row.severity === "critical") ??
    rows.find((i) => i.row.state === "fail");
  if (!issue)
    return (
      <p>مانعی در شواهد قطعی پیدا نشد. موارد نامشخص را جداگانه بررسی کنید.</p>
    );
  return (
    <section className="rounded-xl border border-warning p-4">
      <h2 className="font-bold">
        مهم‌ترین مانع · {guidance[issue.row.rule - 1][0]} ·{" "}
        <bdi>{issue.agent}</bdi>
      </h2>
      <Evidence row={issue.row} at={report.at} action />
    </section>
  );
}
