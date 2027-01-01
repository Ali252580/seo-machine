import { projectLabel } from "@/client/features/projects/projectLabels";
import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import {
  createFileRoute,
  Link,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { selectedSkillsProject } from "@/client/lib/skills-project";
import { getProjects } from "@/serverFunctions/projects";

const SKILLS = [
  ["technical-indexability", "بررسی موانع ایندکس و نشانی اصلی صفحات"],
  ["internal-link-architecture", "پیشنهاد لینک داخلی بین پیلار و کلاسترها"],
  ["seo-coach", "وضعیت سایت و گام بعدی را توضیح می‌دهد."],
  ["seo-project-setup", "ثبت اهداف، رقبا و صفحات مهم"],
  ["seo-audit", "سایت را بررسی و مشکلات مهم را مشخص می‌کند."],
  ["keyword-research", "فرصت‌های کلمات کلیدی را پیدا می‌کند."],
  ["keyword-clustering", "گروه‌بندی کلمات بر اساس هدف جست‌وجو"],
  ["competitive-landscape", "رقبای بازار را بررسی می‌کند."],
  ["competitor-analysis", "تحلیل محتوا و بک‌لینک‌های رقیب"],
  ["link-prospecting", "فرصت‌های دریافت لینک را پیدا می‌کند."],
  [
    "local-seo",
    "بررسی پروفایل کسب‌وکار و جایگاه آن در نقشهٔ گوگل برای خدمت و محدودهٔ انتخابی",
  ],
] as const;

export const Route = createFileRoute("/_app/ai")({
  validateSearch: (search: Record<string, unknown>): { projectId?: string } =>
    typeof search.projectId === "string" ? { projectId: search.projectId } : {},
  component: AiPage,
});

function AiPage() {
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
  });
  const projects = projectsQuery.data;
  const location = useLocation();
  const navigate = useNavigate();
  const selectedProjectId = selectedSkillsProject(location.searchStr, projects);
  const current = projects?.find((p) => p.id === selectedProjectId);
  return (
    <main
      dir="rtl"
      className="h-full overflow-auto px-4 py-6 pb-24 md:px-6 md:py-10"
    >
      <div className="mx-auto max-w-2xl space-y-4">
        <div>
          <WorkspaceTitle kind="chat" title="عامل هوشمند و مهارت‌ها" />
        </div>

        <section className="rounded-xl border border-primary/30 bg-base-100 p-4">
          <h2 className="font-semibold">گفت‌وگو با عامل سئو</h2>
          {projectsQuery.isLoading ? (
            <p className="mt-4 text-sm" role="status">
              در حال دریافت پروژه‌ها…
            </p>
          ) : projectsQuery.isError ? (
            <p className="mt-4 text-sm text-error" role="alert">
              دریافت پروژه‌ها ناموفق بود.
            </p>
          ) : !projects?.length ? (
            <Link to="/projects" className="btn btn-primary mt-5">
              ساخت پروژهٔ اول
            </Link>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] items-end">
              <label className="form-control min-w-0 w-full">
                <span className="mb-1 block text-sm">پروژه</span>
                <select
                  className="select select-bordered w-full"
                  value={selectedProjectId ?? ""}
                  onChange={(event) =>
                    void navigate({
                      to: "/ai",
                      search: { projectId: event.target.value },
                    })
                  }
                >
                  <option disabled value="">
                    پروژه را انتخاب کنید
                  </option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {projectLabel(project)}
                    </option>
                  ))}
                </select>
              </label>
              {selectedProjectId ? (
                <Link
                  to="/p/$projectId/sam"
                  params={{ projectId: selectedProjectId }}
                  className="btn btn-primary"
                >
                  شروع گفت‌وگو
                </Link>
              ) : (
                <button className="btn btn-primary" disabled>
                  شروع گفت‌وگو
                </button>
              )}
              {current?.domain ? (
                <bdi className="break-all text-sm" dir="ltr">
                  {current.domain}
                </bdi>
              ) : (
                !selectedProjectId && (
                  <p role="status" className="text-sm">
                    برای شروع گفت‌وگو یک پروژهٔ در دسترس را انتخاب کنید.
                  </p>
                )
              )}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-3">
            <Link to="/billing" className="btn btn-outline">
              اعتبار و بسته‌ها
            </Link>
          </div>
        </section>

        <section className="rounded-xl border border-base-300 bg-base-100 p-4">
          <h2 className="font-semibold">مهارت‌های آماده</h2>
          <ul className="mt-3 divide-y divide-base-300 border-t border-base-300 text-sm">
            {SKILLS.map(([name, description]) => (
              <li key={name} className="flex flex-col gap-1 py-3 leading-6">
                <span className="font-medium">{description}</span>
                <code
                  dir="ltr"
                  className="text-xs text-end text-base-content/65"
                >
                  {name}
                </code>
              </li>
            ))}
          </ul>
          <details className="mt-4 rounded-lg bg-base-200 px-4 text-sm leading-7">
            <summary className="font-semibold min-h-11 content-center cursor-pointer">
              نمونهٔ درخواست برای سئوی محلی
            </summary>
            <p className="mt-1 text-base-content/70">
              پس از انتخاب پروژه، نام کسب‌وکار، خدمت و شهر را در این درخواست
              جایگزین کنید.
            </p>
            <p className="mt-2">
              «بررسی کن [نام کسب‌وکار] برای [خدمت] در [شهر] در نقشهٔ گوگل چطور
              دیده می‌شود. رقبای نزدیک را نشان بده و سه اقدام مشخص برای بهبود
              پیشنهاد کن.»
            </p>
          </details>
        </section>
      </div>
    </main>
  );
}
