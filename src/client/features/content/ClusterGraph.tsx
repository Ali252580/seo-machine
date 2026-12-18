import { PageEvidence } from "./DiscoveryResults";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Layers,
  Pencil,
} from "lucide-react";
import type { ContentCluster } from "@/shared/contentClusters";
import "./cluster-map.css";

const pageSize = 5;

export function ClusterGraph({
  cluster,
  projectId,
  saved,
  initialUrl,
}: {
  cluster: ContentCluster;
  projectId: string;
  saved: boolean;
  initialUrl?: string;
}) {
  const firstIndex = cluster.pages.findIndex((page) => page.url === initialUrl);
  const [offset, setOffset] = useState(
    Math.floor(Math.max(firstIndex, 0) / pageSize),
  );
  const [selectedUrl, setSelectedUrl] = useState(
    initialUrl ?? cluster.pillar.url,
  );
  const pageCount = Math.max(1, Math.ceil(cluster.pages.length / pageSize));
  const start = Math.min(offset, pageCount - 1);
  const branches = cluster.pages.slice(
    start * pageSize,
    (start + 1) * pageSize,
  );
  const selected =
    branches.find((page) => page.url === selectedUrl) ?? cluster.pillar;

  function changePage(next: number) {
    setOffset(next);
    setSelectedUrl(cluster.pages[next * pageSize]?.url ?? cluster.pillar.url);
  }

  return (
    <section
      aria-label="نمودار ارتباط پیلار و صفحه‌های پشتیبان"
      className="cluster-diagram overflow-hidden rounded-xl border border-base-300"
    >
      <div className="cluster-canvas">
        <div className="cluster-tree">
          <div className="cluster-root">
            <button
              type="button"
              className="cluster-root-card"
              aria-pressed={selected.url === cluster.pillar.url}
              onClick={() => setSelectedUrl(cluster.pillar.url)}
            >
              <Layers size={21} aria-hidden="true" />
              <span className="block text-xs opacity-85">صفحهٔ پیلار</span>
              <strong className="block text-base leading-7">
                {cluster.pillar.title}
              </strong>
            </button>
          </div>
          <ul className="cluster-branches">
            {branches.map((page) => (
              <li key={page.url}>
                <button
                  className="cluster-branch-card"
                  type="button"
                  aria-pressed={selected.url === page.url}
                  onClick={() => setSelectedUrl(page.url)}
                >
                  <FileText size={17} aria-hidden="true" />
                  <span>{page.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {pageCount > 1 && (
        <nav
          aria-label="زیرشاخه‌های نقشه"
          className="flex items-center justify-between gap-2 border-t border-base-300 px-3 py-1.5"
        >
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="زیرشاخه‌های قبلی"
            disabled={start === 0}
            onClick={() => changePage(start - 1)}
          >
            <ChevronRight size={16} />
            قبلی
          </button>
          <span role="status" className="text-xs">
            {(start * pageSize + 1).toLocaleString("fa-IR")} تا{" "}
            {(start * pageSize + branches.length).toLocaleString("fa-IR")} از{" "}
            {cluster.pages.length.toLocaleString("fa-IR")} صفحه
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="زیرشاخه‌های بعدی"
            disabled={start + 1 === pageCount}
            onClick={() => changePage(start + 1)}
          >
            بعدی
            <ChevronLeft size={16} />
          </button>
        </nav>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-base-300 bg-base-100 p-4">
        <div aria-live="polite" className="min-w-0 flex-1 basis-44">
          <p className="text-xs text-base-content/70">
            {selected.url === cluster.pillar.url
              ? "پیلار انتخاب‌شده"
              : "صفحهٔ انتخاب‌شده"}
          </p>
          <p className="my-1 break-words text-sm font-bold">{selected.title}</p>
          <a
            className="inline-flex max-w-full items-center gap-1 text-xs text-primary hover:underline"
            href={selected.url}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink aria-hidden="true" size={13} className="shrink-0" />
            <bdi dir="ltr" className="truncate">
              {selected.url}
            </bdi>
          </a>
          <PageEvidence page={selected} />
        </div>
        {saved && (
          <Link
            className="btn btn-sm btn-outline"
            to="/p/$projectId/content"
            params={{ projectId }}
            search={{ page: selected.url, title: selected.title }}
          >
            <Pencil size={14} aria-hidden="true" />
            نگارش و بهبود
          </Link>
        )}
      </div>
    </section>
  );
}
