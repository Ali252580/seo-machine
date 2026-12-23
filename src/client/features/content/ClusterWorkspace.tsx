import { portfolioFor } from "@/shared/portfolioLinks";
import { pillarSeed } from "@/shared/googleContentIdeas";
import { Link } from "@tanstack/react-router";
import { contentTopicSearch } from "./contentWorkspaceData";
import { ClusterGoogleIdeas } from "./ClusterGoogleIdeas";
import { PageEvidence } from "./DiscoveryResults";
import { useState } from "react";
import { Search, Network, List, Pencil, Trash2 } from "lucide-react";
import {
  matchesClusterPage,
  type ContentCluster,
} from "@/shared/contentClusters";
import { ClusterGraph } from "./ClusterGraph";
import { ClusterLinkPlan } from "./ClusterLinkPlan";

export function ClusterWorkspace({
  clusters,
  domain,
  inventory = [],
  projectId,
  disabled,
  saved,
  onResearch,
  onEdit,
  onRemove,
}: {
  clusters: ContentCluster[];
  domain?: string | null;
  inventory?: ContentCluster["pages"];
  projectId: string;
  disabled: boolean;
  saved: boolean;
  onResearch?: (topic: string) => void;
  onEdit: (cluster: ContentCluster) => void;
  onRemove: (url: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("");
  const [view, setView] = useState<"pages" | "map">("map");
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
      className="overflow-hidden rounded-xl border border-base-300 bg-base-100"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-base-300 p-4">
        <div>
          <h3 className="flex items-center gap-2 font-bold">
            <Network size={20} className="text-primary" aria-hidden="true" />
            گروه‌های موضوعی
          </h3>
        </div>
        <span
          className={`badge badge-outline ${saved ? "badge-success" : "badge-warning"}`}
        >
          {saved ? "نقشهٔ ذخیره‌شده" : "تغییرات ذخیره‌نشده"}
        </span>
      </div>
      <div className="grid lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="min-w-0 border-b border-base-300 bg-base-200/40 lg:border-b-0 lg:border-e">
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
          <p role="status" className="px-4 pb-2 text-xs text-base-content/60">
            {filtered.length.toLocaleString("fa-IR")} از{" "}
            {clusters.length.toLocaleString("fa-IR")} گروه
          </p>
          <nav
            aria-label="انتخاب گروه"
            className="max-h-40 overflow-y-auto p-2 lg:max-h-[36rem]"
          >
            {filtered.map((cluster) => (
              <button
                key={cluster.pillar.url}
                type="button"
                aria-pressed={active?.pillar.url === cluster.pillar.url}
                onClick={() => setSelected(cluster.pillar.url)}
                className={`mb-1 w-full rounded-lg border p-3 text-start focus-visible:outline-2 focus-visible:outline-primary ${active?.pillar.url === cluster.pillar.url ? "border-primary/40 bg-primary/10 text-primary" : "border-transparent hover:bg-base-200"}`}
              >
                <span className="block text-sm font-semibold leading-6">
                  {cluster.pillar.title}
                </span>
                <span className="mt-1 block text-xs opacity-70">
                  {cluster.pages.length.toLocaleString("fa-IR")} صفحهٔ پشتیبان
                </span>
              </button>
            ))}
          </nav>
        </aside>
        {active ? (
          <div className="min-w-0 p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="text-xs font-medium text-primary">
                  صفحهٔ پیلار
                </span>
                <h3 className="mt-1 text-lg font-bold leading-8">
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
            {saved && !disabled && (
              <a
                className="btn btn-sm btn-outline my-2"
                href="#cluster-builder"
                onClick={() => onResearch?.(keyword)}
              >
                پژوهش {keyword}
              </a>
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
            <div
              role="group"
              aria-label="نوع نمایش گروه"
              className="my-5 flex gap-2 border-b border-base-300 pb-3"
            >
              <button
                type="button"
                aria-pressed={view === "pages"}
                onClick={() => setView("pages")}
                className={`btn btn-sm ${view === "pages" ? "btn-primary" : "btn-ghost"}`}
              >
                <List size={16} aria-hidden="true" />
                صفحات ({(active.pages.length + 1).toLocaleString("fa-IR")})
              </button>
              <button
                type="button"
                aria-pressed={view === "map"}
                onClick={() => setView("map")}
                className={`btn btn-sm ${view === "map" ? "btn-primary" : "btn-ghost"}`}
              >
                <Network size={16} aria-hidden="true" />
                نقشهٔ ارتباط‌ها
              </button>
            </div>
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
              <ul className="max-h-[32rem] divide-y divide-base-200 overflow-y-auto">
                {[active.pillar, ...active.pages].map((page, index) => (
                  <li
                    key={page.url}
                    className="flex flex-wrap items-center gap-3 py-3"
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
                      <PageEvidence page={page} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {!saved && (
              <p role="status" className="mt-3 text-sm text-warning">
                برای بررسی لینک‌ها، ابتدا نقشه را ذخیره کنید.
              </p>
            )}
            <div className="mt-5 border-t border-base-300 pt-3">
              <ClusterLinkPlan
                key={JSON.stringify(active)}
                cluster={active}
                projectId={saved ? projectId : undefined}
              />
            </div>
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
