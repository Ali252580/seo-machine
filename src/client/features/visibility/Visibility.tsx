import { SchemaDrafts } from "./SchemaDrafts";
import { IdentityTracker } from "./IdentityTracker";
import { AuditControls } from "./AuditControls";
import { Recognition } from "./Recognition";
import { ShieldCheck } from "lucide-react";
import { Export } from "./Export";
import { Tools } from "./Tools";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useSession } from "@/lib/auth-client";
import {
  visibilityProfile,
  previewVisibility,
  readVisibility,
  runVisibility,
} from "@/serverFunctions/visibility";
import { ProfileForm, type Data } from "./Profile";
import { AccessHelp } from "./AccessHelp";
import { Cards, Findings, Barrier } from "./Findings";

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
        <div className="min-w-0">
          <h1 className="text-lg sm:text-2xl font-bold">
            معرفی سایت به هوش مصنوعی
          </h1>
          {profile.data && (
            <div className="flex items-center gap-1.5 text-xs mt-1 text-base-content/65">
              <ShieldCheck
                size={15}
                className="text-emerald-600"
                aria-hidden="true"
              />
              <span className="sr-only">دامنهٔ تأییدشده</span>
              <bdi dir="ltr">{profile.data.host}</bdi>
            </div>
          )}
        </div>
        {profile.data && (
          <ProfileForm
            key={JSON.stringify([
              sessionProject,
              profile.data.host,
              profile.data.current?.id,
            ])}
            approved={approved === sessionProject}
            data={profile.data}
            account={account}
            projectId={projectId}
            onSaved={() => {
              setApproved(sessionProject);
              void profile.refetch();
            }}
          />
        )}
      </header>
      {profile.isPending ? (
        <p role="status">بررسی دسترسی…</p>
      ) : profile.isError ? (
        <div className="space-y-3">
          <p role="alert">
            {profile.error.message === "FORBIDDEN"
              ? "دسترسی به اطلاعات برند تأیید نشد. اتصال همان دامنه به سرچ کنسول و دسترسی پروژه را بررسی کنید."
              : "اطلاعات برند دریافت نشد. دوباره تلاش کنید."}
          </p>
          <div className="flex flex-wrap gap-2">
            {profile.error.message === "FORBIDDEN" && (
              <a
                className="btn btn-outline min-h-11"
                href={
                  "/p/" +
                  encodeURIComponent(projectId) +
                  "/settings/integrations"
                }
              >
                بررسی اتصال‌ها
              </a>
            )}
            <button
              className="btn btn-primary min-h-11"
              type="button"
              disabled={profile.isFetching}
              onClick={() => void profile.refetch()}
            >
              تلاش دوباره
            </button>
          </div>
        </div>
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
          {profile.data.current ? (
            <Workspace
              projectId={projectId}
              data={profile.data}
              account={account}
            />
          ) : (
            <section className="bg-base-200 rounded-xl p-5">
              <h2 className="text-lg font-bold">تأیید اطلاعات برند</h2>
              <p>
                {profile.data.manage
                  ? "پیشنهاد برند را بررسی و تأیید کنید تا بررسی سایت فعال شود."
                  : "پس از تأیید اطلاعات برند توسط مدیر پروژه، امکان بررسی فراهم می‌شود."}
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
      {(preview.isError || record.isError) && (
        <div role="alert" className="flex items-center flex-wrap gap-2">
          <p>گزارش برند دریافت نشد.</p>
          <button
            type="button"
            className="btn btn-outline min-h-11"
            disabled={preview.isFetching || record.isFetching}
            onClick={() => {
              if (preview.isError) void preview.refetch();
              if (record.isError && selected) void record.refetch();
            }}
          >
            دریافت دوباره
          </button>
        </div>
      )}
      {audit.isError && (
        <p role="alert">
          بررسی انجام نشد. دسترسی پروژه و نسخهٔ تأییدشدهٔ برند را بررسی کنید.
        </p>
      )}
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
      {report && selected && report.profile === profile.id && (
        <IdentityTracker
          key={"identity-" + selected}
          id={selected}
          projectId={projectId}
          manage={data.manage}
          profileId={profile.id}
          count={report.conflicts.length}
          onChecked={() => void preview.refetch()}
        />
      )}
      {data.manage && preview.data?.drafts && (
        <SchemaDrafts items={preview.data.drafts} />
      )}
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
          {report.profile === profile.id && data.manage && (
            <Tools
              key={"tools-" + selected}
              id={selected}
              projectId={projectId}
            />
          )}
          <AccessHelp report={report} />
          <a
            className="btn btn-outline min-h-11"
            href={"/p/" + encodeURIComponent(projectId) + "/reports#final-seo"}
          >
            گزارش نهایی سئو
          </a>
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
