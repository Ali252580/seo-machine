import { ExternalUrlCell } from "@/client/components/table/url";

import { Link } from "@tanstack/react-router";
import { ArrowUp, Trash2, Download } from "lucide-react";
import { type Blueprint } from "./buildBlueprint";
import { identity, type Page } from "@/shared/clusterBlueprint";
import type { ContentCluster } from "@/shared/contentClusters";
import type { useClusterMap } from "./useClusterMap";
import { contentTopicSearch } from "./contentWorkspaceData";

function RelatedPages({ result: r }: { result: Blueprint }) {
  return (
    <>
      {" "}
      {!!r.relatedPages.length && (
        <section className="rounded-xl bg-base-200 p-3 space-y-2">
          <h4 className="font-bold">برای این عبارت‌ها صفحهٔ مرتبط پیدا شد</h4>
          <p>قبل از ساخت صفحهٔ جدید، محتوای فعلی را بررسی کنید.</p>
          {r.relatedPages.map(({ term, url }) => (
            <a
              key={term}
              href={url}
              target="_blank"
              rel="noreferrer"
              className="block link link-primary"
            >
              {term} · بررسی صفحه
            </a>
          ))}
        </section>
      )}
    </>
  );
}
function downloadDraft(draft: object) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "cluster.json";
  a.click();
  URL.revokeObjectURL(url);
}
function TransferNotice({
  source,
  pillar,
}: {
  source: ContentCluster;
  pillar: Page;
}) {
  return (
    <p className="alert alert-warning leading-7">
      با تأیید شما، «{pillar?.title}» از زیرمجموعهٔ «
      {source.pillar.title.split(/[|»]/)[0]}» خارج می‌شود و پیلار گروه جدید
      خواهد شد. بقیهٔ صفحات گروه قبلی حفظ می‌شوند.
    </p>
  );
}
type MapState = ReturnType<typeof useClusterMap>;

export function BlueprintEditor({ map }: { map: MapState }) {
  const { pillar, members, group, info, update, select, sources } = map;
  const { ideas, result: r, topic } = info;
  const planned = group?.planned ?? ideas;
  const setIdeas = (next: string[]) =>
    update({
      ideas: next,
      removedIdeas: [
        ...(info.removedIdeas ?? []),
        ...ideas.filter((t) => t.trim() && !next.includes(t)),
      ],
    });
  const change = (p: Page) =>
    update({ titles: { ...info.titles, [p.url]: p.title } });
  const row = (p: Page, i: number) => (
    <div key={p.url} className="space-y-1 py-2">
      <div className="flex flex-wrap sm:flex-nowrap gap-1 items-center">
        <span className="text-xs text-primary w-14 shrink-0 me-auto">
          {i < 0 ? "پیلار" : "پشتیبان"}
        </span>
        <input
          aria-label={i < 0 ? "عنوان پیلار" : "عنوان پشتیبان " + (i + 1)}
          className="input input-sm order-last sm:order-none w-full min-w-0"
          value={p.title}
          maxLength={180}
          onChange={(e) => change({ ...p, title: e.target.value })}
        />
        {i >= 0 && (
          <button
            type="button"
            className="btn btn-sm btn-square btn-ghost"
            title="تبدیل به پیلار"
            aria-label={"تبدیل به پیلار " + p.title}
            onClick={() => {
              map.integrate({
                pillar: p,
                pages: pillar && !sources.length ? [pillar] : [],
              });
            }}
          >
            <ArrowUp size={16} />
          </button>
        )}
        <button
          type="button"
          className="btn btn-square btn-ghost btn-sm text-error"
          aria-label={"حذف از پیش‌نویس " + p.title}
          onClick={() =>
            i < 0
              ? map.clearPillar()
              : select(map.selected.filter((pageUrl) => pageUrl !== p.url))
          }
        >
          <Trash2 size={15} />
        </button>
      </div>
      <ExternalUrlCell
        wrap
        value={p.url}
        label={p.title}
        className="inline-flex items-center gap-1 text-xs link link-primary"
      />
      <p className="text-xs text-base-content/70">
        {r?.options.find((o) => identity(o.page) === identity(p))?.why}
      </p>
    </div>
  );
  return (
    <div className="border-t border-base-300 pt-3 space-y-3 text-sm">
      {r && (
        <div className="bg-primary/5 p-3 rounded-xl space-y-2 leading-7">
          <h3 className="font-bold">نتیجهٔ تحقیق «{r.keyword}»</h3>
          <p>{r.summary}</p>
          {r.pillar?.url === pillar?.url && <p>{r.reason}</p>}
          {r.issues.length > 0 && (
            <p role="status" className="text-xs leading-6">
              {r.issues.join(" ")}
            </p>
          )}
          <details>
            <summary className="cursor-pointer link">
              شواهد و منابع تحقیق
            </summary>
            <p>{r.terms.join("، ")}</p>
            {r.references.map((ref) => (
              <div key={ref.url}>
                <ExternalUrlCell wrap value={ref.url} label={ref.title} />
              </div>
            ))}
            {r.choices.map((c) => (
              <p key={c.page.url}>
                {c.page.title} ·{" "}
                {c.metric
                  ? c.metric.clicks.toLocaleString("fa") +
                    " کلیک و " +
                    c.metric.impressions.toLocaleString("fa") +
                    " نمایش برای عبارت اصلی"
                  : "بررسی محتوای صفحه"}
              </p>
            ))}
          </details>
        </div>
      )}{" "}
      <div className="divide-y divide-base-300">
        {pillar ? (
          row(pillar, -1)
        ) : (
          <p className="py-2">
            در «تنظیمات اختیاری» از فهرست صفحات سایت پیلار را انتخاب کنید یا{" "}
            <Link
              className="link link-primary"
              to="/p/$projectId/content"
              params={{ projectId: map.projectId }}
              search={contentTopicSearch(topic)}
            >
              طرح نگارش پیلار را باز کنید
            </Link>
            .
          </p>
        )}
        {members.map(row)}
      </div>
      {r && <RelatedPages result={r} />}{" "}
      <h4 className="font-bold">موضوع‌های پیشنهادی برای نگارش</h4>
      {ideas.map((idea, i) => (
        <div key={i} className="flex gap-2 items-center">
          <input
            aria-label={"موضوع پیشنهادی " + (i + 1)}
            className="input input-sm min-w-0 flex-1"
            value={idea}
            maxLength={100}
            onChange={(e) =>
              setIdeas(ideas.map((s, j) => (j === i ? e.target.value : s)))
            }
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label={"حذف موضوع " + idea}
            onClick={() => setIdeas(ideas.filter((_, j) => i !== j))}
          >
            حذف
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn btn-sm btn-outline"
        disabled={ideas.length >= 20}
        onClick={() => setIdeas([...ideas, ""])}
      >
        افزودن موضوع
      </button>
      {pillar &&
        sources.map((source) => (
          <TransferNotice
            key={source.pillar.url}
            source={source}
            pillar={pillar}
          />
        ))}{" "}
      <button
        disabled={!group}
        className="btn btn-ghost"
        onClick={() => {
          downloadDraft({
            group,
            keyword: topic,
            planned,
            sources: r?.references.map((s) => s.url),
          });
        }}
      >
        <Download size={15} />
        دریافت فایل
      </button>
    </div>
  );
}
