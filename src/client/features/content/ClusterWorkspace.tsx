import { portfolioFor } from "@/shared/portfolioLinks";
import { pillarSeed } from "@/shared/googleContentIdeas";
import { Link } from "@tanstack/react-router";
import { contentTopicSearch } from "./contentWorkspaceData";
import { ClusterGoogleIdeas } from "./ClusterGoogleIdeas";
import { PageEvidence } from "./DiscoveryResults";
import { useState } from "react";
import {
  Search,
  Network,
  List,
  Pencil,
  Trash2,
  Lightbulb,
  Link2,
  CheckCircle2,
} from "lucide-react";
import {
  matchesClusterPage,
  type ContentCluster,
} from "@/shared/contentClusters";
import { ClusterGraph } from "./ClusterGraph";
import { ClusterLinkPlan } from "./ClusterLinkPlan";

type WorkspaceView = "pages" | "map" | "ideas" | "links";
function WorkspaceViews({
  active,
  view,
  setView,
}: {
  active: ContentCluster;
  view: WorkspaceView;
  setView: (view: WorkspaceView) => void;
}) {
  return (
    <div
      role="group"
      aria-label="نوع نمایش گروه"
      className="mt-4 mb-3 grid grid-cols-2 sm:grid-cols-4 gap-1"
    >
      {(
        [
          ["map", "نقشه", Network],
          [
            "pages",
            "صفحات (" + (active.pages.length + 1).toLocaleString("fa") + ")",
            List,
          ],
          ["ideas", "موضوع‌ها", Lightbulb],
          ["links", "لینک داخلی", Link2],
        ] as const
      ).map(([id, label, Icon]) => (
        <button
          key={id}
          type="button"
          onClick={() => setView(id)}
          aria-pressed={view === id}
          className={
            "inline-flex gap-1.5 items-center justify-center py-3 px-1 text-xs sm:text-sm rounded-xl transition-colors " +
            (view === id
              ? "text-primary font-bold bg-primary/10"
              : "text-base-content/70 font-medium hover:bg-base-200")
          }
        >
          <Icon size={15} />
          {label}
        </button>
      ))}
    </div>
  );
}
export function ClusterWorkspace({
  clusters,
  domain,
  inventory = [],
  projectId,
  disabled,
  saved,
  onEdit,
  onRemove,
}: {
  clusters: ContentCluster[];
  domain?: string | null;
  inventory?: ContentCluster["pages"];
  projectId: string;
  disabled: boolean;
  saved: boolean;
  onEdit: (cluster: ContentCluster) => void;
  onRemove: (url: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("");
  const [view, setView] = useState<WorkspaceView>("map");
  const filterText = search.trim();
  const matches = (page: ContentCluster["pillar"]) =>
    matchesClusterPage(page, search);
  const filtered = clusters.filter((cluster) =>
    [cluster.pillar, ...cluster.pages].some(matches),
  );
  const active =
    filtered.find((cluster) => cluster.pillar.url === selected) ?? filtered[0];
  const keyword = active
    ? active.pillar.pillarTopics?.[0] || pillarSeed(active.pillar)
    : "";
  const portfolio =
    active &&
    domain &&
    portfolioFor(domain, keyword, inventory, active.pillar.url);
  const matchUrl =
    filterText && active
      ? [active.pillar, ...active.pages].find(matches)?.url
      : undefined;
  return (
    <section
      aria-label="مرور گروه‌های موضوعی"
      className="overflow-hidden rounded-2xl shadow-sm border border-base-300 bg-base-100"
    >
      <div className="grid lg:grid-cols-[270px_minmax(0,1fr)]">
        <aside className="min-w-0 border-b border-base-300 bg-base-200/40 lg:border-b-0 lg:border-e">
          <div className="flex gap-2 items-center justify-between px-4 pt-4">
            <h2 className="font-bold">گروه‌های موضوعی</h2>
            {saved && (
              <span className="flex gap-1 items-center text-xs text-success">
                <CheckCircle2 size={13} />
                ذخیره‌شده
              </span>
            )}
          </div>
          <label className="input input-bordered mx-3 my-3 flex w-auto items-center gap-2">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              className="min-w-0"
              aria-label="جست‌وجوی گروه یا صفحه"
              placeholder="عنوان، نشانی یا عبارت گوگل"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <p role="status" className="px-4 pb-2 text-xs text-base-content/75">
            {filtered.length.toLocaleString("fa-IR")} از{" "}
            {clusters.length.toLocaleString("fa-IR")} گروه
          </p>
          {active && (
            <div className="lg:hidden px-3 pb-3">
              <select
                className="select min-h-11 w-full min-w-0 truncate pe-10"
                aria-label="انتخاب گروه"
                value={active.pillar.url}
                onChange={(event) => setSelected(event.target.value)}
              >
                {filtered.map((group) => (
                  <option key={group.pillar.url} value={group.pillar.url}>
                    {group.pillar.title}
                  </option>
                ))}
              </select>
              <p className="text-sm mt-2 leading-6 text-base-content/75">
                {active.pages.length.toLocaleString("fa")} صفحهٔ پشتیبان
              </p>
            </div>
          )}
          <nav
            aria-label="انتخاب گروه"
            className="hidden lg:block overflow-y-auto p-2 max-h-[36rem]"
          >
            {filtered.map((cluster) => (
              <button
                key={cluster.pillar.url}
                type="button"
                aria-pressed={active?.pillar.url === cluster.pillar.url}
                onClick={() => setSelected(cluster.pillar.url)}
                className={`mb-1 w-full rounded-lg border p-3 text-start focus-visible:outline-2 focus-visible:outline-primary ${active?.pillar.url === cluster.pillar.url ? "border-primary/40 bg-primary/10 text-primary" : "border-transparent hover:bg-base-200"}`}
              >
                <span className="line-clamp-2 text-sm font-semibold leading-6 break-words">
                  {cluster.pillar.title}
                </span>
                <span className="mt-1 block text-xs opacity-70">
                  {cluster.pages.length.toLocaleString("fa-IR")} پشتیبان ·{" "}
                  {(cluster.planned?.length ?? 0).toLocaleString("fa")} موضوع
                  نگارش
                </span>
              </button>
            ))}
          </nav>
        </aside>
        {active ? (
          <div className="min-w-0 p-3 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1 basis-36">
                <span className="text-xs font-medium text-primary">
                  صفحهٔ پیلار
                </span>
                <h3 className="mt-1 text-sm sm:text-lg font-bold leading-6 sm:leading-8">
                  <a
                    className="link link-primary break-words"
                    href={active.pillar.url}
                    title={active.pillar.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {active.pillar.title}
                  </a>
                </h3>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onEdit(active)}
                  className="btn btn-sm btn-outline"
                >
                  <Pencil size={14} aria-hidden="true" />
                  اصلاح گروه
                </button>
                <button
                  type="button"
                  disabled={disabled || !saved}
                  onClick={() => onRemove(active.pillar.url)}
                  className="btn btn-sm btn-ghost text-error"
                  aria-label={`حذف گروه ${active.pillar.title}`}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <WorkspaceViews active={active} view={view} setView={setView} />
            {view === "ideas" && (
              <div>
                {!active.planned?.length && (
                  <p className="text-sm text-base-content/70 py-3">
                    برای این گروه هنوز موضوعی برای نگارش ثبت نشده است.
                  </p>
                )}
                {active.planned?.length ? (
                  <div className="my-3 rounded-xl bg-primary/5 p-3 text-sm">
                    <h4 className="font-bold mb-2">
                      موضوع‌های پیشنهادی برای نگارش
                    </h4>
                    {active.planned.map((term) => (
                      <div
                        key={term}
                        className="flex items-center justify-between gap-2 py-1"
                      >
                        <span>{term}</span>
                        {saved && (
                          <Link
                            className="btn btn-sm btn-outline"
                            to="/p/$projectId/content"
                            params={{ projectId }}
                            search={{
                              ...contentTopicSearch(term),
                              brief:
                                "زیرموضوع پیلار " +
                                active.pillar.title +
                                " · " +
                                active.pillar.url,
                            }}
                          >
                            بررسی و نگارش
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                ) : null}
                {saved && (
                  <ClusterGoogleIdeas projectId={projectId} cluster={active} />
                )}
              </div>
            )}
            {view === "pages" && (
              <>
                {" "}
                {portfolio && (
                  <div className="my-3 rounded-lg bg-base-200 p-3 text-sm">
                    <span>نمونه‌کارهای مرتبط · </span>
                    <a
                      className="link link-primary"
                      href={portfolio.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {portfolio.title.split(/[|«»]/)[0]}
                    </a>
                  </div>
                )}
              </>
            )}
            {view === "map" ? (
              <>
                <ClusterGraph
                  key={JSON.stringify([active.pillar.url, matchUrl])}
                  cluster={active}
                  saved={saved}
                  projectId={projectId}
                  initialUrl={matchUrl}
                />
                <p className="mt-2 flex items-center gap-2 text-xs leading-6 text-base-content/70">
                  <span
                    aria-hidden="true"
                    className="w-6 shrink-0 border-t-2 border-dashed border-primary/60"
                  />
                  خط‌چین‌ها لینک‌های پیشنهادی‌اند.
                </p>
              </>
            ) : (
              view === "pages" && (
                <ul className="max-h-[32rem] divide-y divide-base-200 overflow-y-auto">
                  {[active.pillar, ...active.pages].map((page, index) => (
                    <li
                      key={page.url}
                      className="flex flex-wrap items-start gap-2 py-3 sm:gap-3"
                    >
                      <span
                        className={`badge badge-sm shrink-0 ${index === 0 ? "badge-primary" : "badge-ghost"}`}
                      >
                        {index === 0 ? "پیلار" : "کلاستر"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <a
                          className="link link-primary break-words text-sm font-medium leading-6"
                          href={page.url}
                          title={page.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {page.title}
                        </a>
                        <PageEvidence page={page} compact />
                      </div>
                    </li>
                  ))}
                </ul>
              )
            )}
            {!saved && (
              <p role="status" className="mt-3 text-sm text-warning">
                برای بررسی لینک‌ها، ابتدا نقشه را ذخیره کنید.
              </p>
            )}
            {view === "links" && (
              <div className="mt-3">
                <ClusterLinkPlan
                  key={JSON.stringify(active)}
                  cluster={active}
                  projectId={saved ? projectId : undefined}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="p-12 text-center text-sm leading-7">
            <p>گروهی با این عنوان یا نشانی پیدا نشد.</p>
            <button
              type="button"
              className="btn btn-sm btn-ghost mt-3"
              onClick={() => setSearch("")}
            >
              پاک‌کردن جست‌وجو
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
