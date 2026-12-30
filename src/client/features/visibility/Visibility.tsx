import { Recognition, PageLink } from "./Recognition";
import { ShieldCheck, LoaderCircle, RefreshCw } from "lucide-react";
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
import { Cards, Findings, Barrier } from "./Findings";

const date = (v: string) =>
  formatPersianDate(v, { dateStyle: "medium", timeStyle: "short" });
export function Visibility({ projectId }: { projectId: string }) {
  const { data: session } = useSession();
  const account = session?.user.id;
  const [approved, setApproved] = useState<string>();
  const sessionProject = JSON.stringify([account, projectId]);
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
      className="mx-auto max-w-6xl min-w-0 w-full overflow-auto space-y-4 px-3 py-4 sm:px-6 sm:py-6 text-sm leading-7 [overflow-wrap:anywhere] [&_button]:min-h-11 [&_summary]:min-h-11 [&_summary]:content-center"
    >
      <header className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-lg sm:text-2xl font-bold">
          معرفی سایت به هوش مصنوعی
        </h1>
        {profile.data && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {profile.data.current && (
              <button
                type="button"
                className="btn btn-ghost btn-sm text-primary"
                onClick={() => {
                  const panel = document.getElementById("visibility-brand");
                  if (panel instanceof HTMLDetailsElement) {
                    panel.open = true;
                    panel.querySelector("summary")?.focus();
                    panel.scrollIntoView({ block: "start" });
                  }
                }}
              >
                اطلاعات برند
              </button>
            )}
            <ShieldCheck
              size={17}
              className="text-emerald-600"
              aria-hidden="true"
            />
            دامنهٔ تأییدشده{" "}
            <bdi dir="ltr" className="font-semibold">
              {profile.data.host}
            </bdi>
          </div>
        )}
      </header>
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
          {!profile.data.manage && (
            <p>فقط مشاهده · ویرایش و خروجی در اختیار مدیر پروژه است.</p>
          )}
          {approved === sessionProject && (
            <p role="status" className="text-success">
              اطلاعات برند تأیید و ذخیره شد.
            </p>
          )}
          <ProfileForm
            approved={approved === sessionProject}
            data={profile.data}
            account={account}
            projectId={projectId}
            onSaved={() => {
              setApproved(sessionProject);
              void profile.refetch();
            }}
          />
          {profile.data.current ? (
            <Workspace
              projectId={projectId}
              data={profile.data}
              account={account}
            />
          ) : (
            <section className="bg-base-200 rounded-xl p-5">
              <h2 className="text-lg font-bold">
                شناسایی برند هنوز بررسی نشده است
              </h2>
              <p>
                ابتدا اطلاعات برند را تأیید کنید. سپس نام برند، راه تماس و
                دسترسی خزنده‌ها را در صفحات سایت بررسی کنید.
              </p>
            </section>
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
  const [focus, choose] = useState<{
    agent: string;
    id?: string;
    turn: number;
  }>();
  const onSelect = (agent: string) => {
    choose((prev) => ({ agent, id: selected, turn: (prev?.turn ?? 0) + 1 }));
    requestAnimationFrame(() => {
      const title = document.getElementById("visibility-results");
      title?.focus();
      title?.scrollIntoView({ block: "start" });
    });
  };
  return (
    <>
      {preview.isError || record.isError || audit.isError ? (
        <p role="alert">
          ممیزی در دسترس نیست. دسترسی، نسخهٔ برند و وضعیت سرویس را بررسی کنید.
        </p>
      ) : null}
      {report && (
        <>
          {(report.profile !== profile.id || selected !== previous[0]?.id) && (
            <p className="bg-amber-100 text-amber-900 rounded-lg px-4 py-2">
              در حال مشاهدهٔ گزارش قبلی هستید.{" "}
              {report.profile !== profile.id
                ? "اطلاعات برند از آن زمان تغییر کرده است."
                : ""}
            </p>
          )}
          <Recognition
            onSelect={onSelect}
            report={report}
            name={
              report.profile === profile.id ? profile.profile.name : undefined
            }
          />
        </>
      )}
      {selected && record.isPending && (
        <p role="status">در حال دریافت گزارش…</p>
      )}
      <AuditControls
        projectId={projectId}
        preview={preview.data}
        loading={preview.isPending}
        busy={audit.isPending}
        manage={data.manage}
        selected={selected}
        select={select}
        run={() => audit.mutate()}
        report={!!report}
      />
      {report && <Barrier key={"priority-" + selected} report={report} />}

      {report && (
        <Cards key={"access-" + selected} report={report} onSelect={onSelect} />
      )}
      {report && (
        <>
          <p className="text-xs text-base-content/70">
            خزندهٔ پروژه · مجاز{" "}
            {report.access["OpenSEO-Audit"].allowed.toLocaleString("fa")} ·
            مسدود {report.access["OpenSEO-Audit"].blocked.toLocaleString("fa")}{" "}
            · نامشخص{" "}
            {report.access["OpenSEO-Audit"].unknown.toLocaleString("fa")}
          </p>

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
            initialAgent={focus?.id === selected ? focus?.agent : undefined}
            key={
              "findings-" +
              selected +
              (focus?.id === selected ? focus?.turn : "")
            }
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
function AuditControls({
  projectId,
  preview,
  loading,
  busy,
  manage,
  selected,
  select,
  run,
  report,
}: {
  projectId: string;
  preview?: Awaited<ReturnType<typeof previewVisibility>>;
  loading: boolean;
  busy: boolean;
  manage: boolean;
  selected?: string;
  select: (id: string) => void;
  run: () => void;
  report: boolean;
}) {
  const latest = preview?.latest,
    previous = preview?.previous ?? [];
  return (
    <section className="flex items-center flex-wrap gap-x-4 gap-y-2 rounded-2xl border border-base-300 bg-base-100 p-4">
      {!report && !selected && !loading && preview && (
        <div className="basis-full">
          <h2 className="font-bold text-base">اطلاعات برند تأیید شد</h2>
          <p>
            {latest
              ? "اکنون بررسی کنید که نشان‌های برند در متن سایت پیدا می‌شوند یا خیر."
              : "برای بررسی نام برند و دسترسی خزنده‌ها، ابتدا ممیزی فنی را اجرا کنید."}
          </p>
        </div>
      )}
      {loading && <p>در حال دریافت نمونه…</p>}
      {preview?.status === "running" && <p>خزش فنی هنوز در حال اجراست.</p>}
      {preview?.status === "failed" && (
        <p>آخرین خزش ناموفق بود. نتیجهٔ جدیدی از آن ساخته نمی‌شود.</p>
      )}
      {latest ? (
        <>
          <details className="order-3 min-w-0 open:basis-full">
            <summary className="cursor-pointer">
              پیش‌نمایش {latest.urls.length.toLocaleString("fa-IR")} صفحه ·{" "}
              {date(latest.at)}
            </summary>
            {latest.urls.map((url) => (
              <p key={url}>
                <PageLink url={url} />
              </p>
            ))}
          </details>
          {Date.now() - Date.parse(latest.at) > 7 * 86400000 && (
            <p className="bg-amber-100 text-amber-900 rounded-lg px-2 text-xs py-1">
              خزش بیش از ۷ روز پیش
            </p>
          )}
          {manage && (
            <button
              className="btn btn-primary w-full sm:w-auto"
              disabled={busy}
              onClick={() => run()}
            >
              {busy ? (
                <LoaderCircle
                  className="animate-spin motion-reduce:animate-none"
                  size={17}
                />
              ) : (
                <RefreshCw size={17} />
              )}
              {busy
                ? "در حال بررسی…"
                : report
                  ? "بررسی دوباره"
                  : "بررسی آمادگی سایت"}
            </button>
          )}
        </>
      ) : (
        preview && <p>خزش کامل برای این دامنه موجود نیست.</p>
      )}
      <a
        className="link link-primary order-4"
        href={"/p/" + encodeURIComponent(projectId) + "/audit"}
      >
        خزش تازه
      </a>

      {previous.length > 0 && (
        <label className="flex flex-wrap gap-2 items-center min-w-0">
          تاریخچهٔ ممیزی{" "}
          <select
            className="select w-auto max-w-full"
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
      {latest && (
        <p className="basis-full order-last text-xs text-base-content/70">
          بررسی از آخرین خزش، رایگان است. برای دیدن تغییرات سایت ابتدا خزش تازه
          بگیرید.
        </p>
      )}
    </section>
  );
}
