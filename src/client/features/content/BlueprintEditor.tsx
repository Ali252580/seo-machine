import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUp, Trash2, Download } from "lucide-react";
import { type Blueprint } from "./buildBlueprint";
import { identity, mergeBlueprint, type Page } from "@/shared/clusterBlueprint";
import {
  normalizeTopicText,
  mergeDiscoveredPages,
  type ContentCluster,
} from "@/shared/contentClusters";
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
export function BlueprintEditor({
  result: r,
  map,
  blocked,
  stale,
  close,
}: {
  result: Blueprint;
  map: MapState;
  blocked: boolean;
  stale: boolean;
  close: () => void;
}) {
  const [pillar, setPillar] = useState<Page | undefined>(r.pillar);
  const [members, setMembers] = useState<Page[]>(r.pages);
  const [ideas, setIdeas] = useState(r.planned);
  const [topic, setTopic] = useState(r.keyword);
  const [search, setSearch] = useState("");
  const used = new Set([...(pillar ? [pillar] : []), ...members].map(identity));
  const reserved = new Set(
    map.clusters
      .filter(
        (g) =>
          g !== r.existing &&
          (!r.existing || identity(g.pillar) !== identity(r.existing.pillar)),
      )
      .flatMap((g) => [g.pillar, ...g.pages].map(identity)),
  );
  const choices = mergeDiscoveredPages([...r.list, ...map.pages])
    .filter(
      (p) =>
        !used.has(identity(p)) &&
        !reserved.has(identity(p)) &&
        (!search ||
          normalizeTopicText(p.title + " " + p.url).includes(
            normalizeTopicText(search),
          )),
    )
    .slice(0, 40);
  const planned = [...new Set(ideas.map((i) => i.trim()).filter(Boolean))];
  const group: ContentCluster | undefined = pillar
    ? {
        pillar: {
          ...pillar,
          pillarTopics: [
            ...new Set([
              topic.trim(),
              ...(r.existing?.pillar.pillarTopics ?? []),
              ...(pillar.pillarTopics ?? []),
            ]),
          ].slice(0, 50),
        },
        pages: members,
        planned,
      }
    : undefined;
  const source =
    pillar &&
    map.clusters.find(
      (g) =>
        g.pages.some((q) => identity(q) === identity(pillar)) &&
        (!r.existing || identity(r.existing.pillar) !== identity(g.pillar)),
    );
  const invalid =
    blocked ||
    stale ||
    !group ||
    !topic.trim() ||
    !pillar?.title.trim() ||
    members.some((p) => !p.title.trim()) ||
    planned.some((i) => i.length < 2) ||
    (!r.existing && map.clusters.length >= 20);
  const add = (p: Page) => {
    if (!pillar) setPillar(p);
    else if (members.length < 20) setMembers([...members, p]);
    setSearch("");
  };
  const change = (p: Page, i: number) => {
    if (i < 0) setPillar(p);
    else setMembers(members.map((m, j) => (j === i ? p : m)));
  };
  const row = (p: Page, i: number) => (
    <div key={p.url} className="space-y-1 py-2">
      <div className="flex gap-1 items-center">
        <span className="text-xs text-primary w-14 shrink-0">
          {i < 0 ? "پیلار" : "پشتیبان"}
        </span>
        <input
          aria-label={i < 0 ? "عنوان پیلار" : "عنوان پشتیبان " + (i + 1)}
          className="input input-sm w-full min-w-0"
          value={p.title}
          maxLength={180}
          onChange={(e) => change({ ...p, title: e.target.value }, i)}
        />
        {i >= 0 && (
          <button
            type="button"
            className="btn btn-sm btn-square btn-ghost"
            title="تبدیل به پیلار"
            aria-label={"تبدیل به پیلار " + p.title}
            onClick={() => {
              if (pillar) {
                if (source)
                  setMembers(members.filter((_, index) => index !== i));
                else change(pillar, i);
                setPillar(p);
              }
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
              ? setPillar(undefined)
              : setMembers(members.filter((_, j) => i !== j))
          }
        >
          <Trash2 size={15} />
        </button>
      </div>
      <a
        className="link text-xs break-all"
        href={p.url}
        target="_blank"
        rel="noreferrer"
      >
        <bdi>{identity(p)}</bdi>
      </a>
      <p className="text-xs text-base-content/70">
        {r.options.find((o) => identity(o.page) === identity(p))?.why}
      </p>
    </div>
  );
  return (
    <div className="border-t border-base-300 pt-3 space-y-3 text-sm">
      <div className="bg-primary/5 p-3 rounded-xl space-y-2 leading-7">
        <h3 className="font-bold">پیش‌نویس قابل ویرایش</h3>
        <p>{r.summary}</p>
        <p>{r.reason}</p>
        {r.issues.length > 0 && (
          <p role="status" className="text-xs leading-6">
            {r.issues.join(" ")}
          </p>
        )}
        <details>
          <summary className="cursor-pointer link">شواهد و منابع تحقیق</summary>
          <p>{r.terms.join("، ")}</p>
          {r.references.map((ref) => (
            <a
              key={ref.url}
              className="block link link-primary wrap-anywhere"
              href={ref.url}
              target="_blank"
              rel="noreferrer"
            >
              {ref.title || ref.url}
            </a>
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
      <label className="flex gap-2 items-center">
        موضوع اصلی
        <input
          className="input input-sm min-w-0 flex-1"
          maxLength={100}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
      </label>
      <div className="divide-y divide-base-300">
        {pillar ? (
          row(pillar, -1)
        ) : (
          <p className="py-2">
            پیلار انتخاب نشده است. صفحه‌ای از فهرست زیر انتخاب کنید یا{" "}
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
      <div className="flex flex-wrap gap-2">
        <input
          className="input input-sm min-w-0 flex-1"
          placeholder="جست‌وجو در صفحات سایت"
          aria-label="جست‌وجو در صفحات سایت"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="select select-sm max-w-full"
          value=""
          disabled={!!pillar && members.length >= 20}
          aria-label="افزودن صفحه به نقشه"
          onChange={(e) => {
            const p = choices.find((c) => c.url === e.target.value);
            if (p) add(p);
          }}
        >
          <option value="">
            {pillar ? "افزودن صفحهٔ پشتیبان" : "انتخاب پیلار"}
          </option>
          {choices.map((p) => (
            <option key={p.url} value={p.url}>
              {p.title}
              {r.options.find((o) => o.page.url === p.url)?.insight?.review
                ? " · احتمال رقابت داخلی"
                : ""}
            </option>
          ))}
        </select>
      </div>
      <RelatedPages result={r} />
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
      {source && pillar && <TransferNotice source={source} pillar={pillar} />}
      {stale && (
        <p role="alert">نقشه تغییر کرده است. پیش از ذخیره دوباره بررسی کنید.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          className="btn btn-primary"
          disabled={invalid}
          onClick={() => {
            if (!group || invalid) return;
            const next = r.existing
              ? map.clusters.map((g) =>
                  identity(g.pillar) === identity(r.existing!.pillar)
                    ? group
                    : g,
                )
              : mergeBlueprint(map.clusters, group);
            map.begin();
            map.save.mutate(next, { onSuccess: close });
          }}
        >
          {map.save.isPending
            ? "در حال ذخیره…"
            : source
              ? "تأیید انتقال صفحه و ذخیرهٔ گروه"
              : r.existing
                ? "ذخیرهٔ تغییرات گروه"
                : "تأیید و ذخیره در نقشه"}
        </button>
        <button
          className="btn btn-ghost"
          onClick={() => {
            downloadDraft({
              group,
              keyword: topic,
              planned,
              sources: r.references.map((s) => s.url),
            });
          }}
        >
          <Download size={15} />
          دریافت فایل
        </button>
        <button className="btn btn-ghost" onClick={close}>
          بستن پیش‌نویس
        </button>
      </div>
    </div>
  );
}
