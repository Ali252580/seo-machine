import { researchContext } from "./planContext";
import { DeepResearch, recoverStudy } from "./DeepResearch";
import { questionsFor, coverage } from "@/shared/articleEvidence";
import { goalsFor } from "./WritingControls";
import { typeLabels, languageOf, optionsError } from "@/shared/articleOptions";
import { sectionBudget, completeOutline } from "@/shared/articleStructure";
import { PlanSources, ReadStatus } from "./PlanSources";
import { OutlineEditor } from "./OutlineEditor";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  planSchema,
  reference,
  suggestedOutline,
  titles,
  type Plan,
} from "@/shared/editorial";
import type { LiveInput } from "@/shared/liveWriting";
import type { ProjectEditorState } from "./useProjectEditor";
import { studySources } from "./researchQueries";

export type Prepared = {
  plan: Plan;
  sources: LiveInput["sources"];
  key: string;
};
export function EditorialPlan({
  e,
  approve,
  prepared,
  researchEnabled,
}: {
  e: ProjectEditorState;
  researchEnabled: boolean;
  approve: (x?: Prepared) => void;
  prepared?: Prepared;
}) {
  const settings = e.settings;
  const locale = e.project?.languageCode ?? "fa";
  const fa = languageOf({ locale, settings });
  const topic = e.keyword.trim();
  const range = goalsFor(e);
  const kind = range.type;
  const audience = settings.audience || "مخاطب " + topic;
  const store = e.storageKey + ":research:" + topic;
  const [study, setStudy] = useState(() => recoverStudy(store));
  const [question, ask] = useState(topic);
  const [voice, sample] = useState("");
  const [rows, setRows] = useState(() => suggestedOutline(kind, fa, topic));

  const [manual, notes] = useState("");
  const [excluded, hide] = useState<string[]>([]);
  const [scopes, setScopes] = useState<Record<string, string>>({});
  const [extra, add] = useState<LiveInput["sources"]>([]);
  const read = useMutation({
    retry: false,
    mutationFn: () =>
      studySources(e.queryClient, e.projectId, topic, [], {
        selected: e.selectedReferences,
        translatedTopic: e.referenceTranslation.trim() || undefined,
      }),
    onSuccess: (r) => {
      setRows((list) => list.map((row) => ({ ...row, claimIds: [] })));
      add(
        r.references.flatMap((v) => {
          const s = reference.safeParse(v.editorial);
          return s.success ? [s.data] : [];
        }),
      );
    },
  });
  const refs =
    e.ready?.reading?.references ?? e.sharedStudy?.reading.references ?? [];
  const seen = new Set<string>();
  const found = [
    ...extra,
    ...(study?.sources ?? []),
    ...refs.map((r) => r.editorial),
  ].flatMap((r) => {
    const s = reference.safeParse(r);
    if (!s.success || seen.has(s.data.url)) return [];
    seen.add(s.data.url);
    return [s.data];
  });
  const selected = found.filter((s) => !excluded.includes(s.url)).slice(0, 8);
  const sources = [
    ...selected.map((s) => ({
      ...s,
      scope: scopes[s.url]?.trim() || undefined,
    })),
    ...manual
      .trim()
      .split(/\n+/)
      .filter(Boolean)
      .map((line) => {
        const [url, ...parts] = line.trim().split(/\s+/);
        return { url, note: parts.join(" ") };
      }),
  ];
  const { demand, links, results } = researchContext(e);
  const questions = questionsFor(question, rows, demand);
  const evidence = coverage(questions, selected);
  const needsResearch =
    settings.research === "deep" && !selected.some((s) => s.proof);
  const outline = completeOutline(rows, fa, settings);
  const budget: Record<string, number> = sectionBudget(
    outline,
    range.targetWords,
    settings,
  );
  const result = planSchema.safeParse({
    kind: e.kind,
    research: study ? { ...study.research, ...evidence, questions } : undefined,
    intent: kind,
    locale,
    settings,
    question,
    audience,
    value: e.brief,
    outline,
    action: e.targetPage
      ? "refresh"
      : e.canGenerateFromReview
        ? "new"
        : "needs_input",
    voice: voice.trim().split(/\n+/).filter(Boolean),
    demand,
    results,
    links: settings.links === "off" ? [] : links,
    revision: String(e.topicReview.submittedAt),
    approved: true,
  });
  if (prepared) return <PlanSources prepared={prepared} approve={approve} />;
  if (!topic) return <p>ابتدا عبارت هدف مقاله را وارد کنید.</p>;
  const ok =
    !needsResearch &&
    rows.filter((r) => r.level === 2).length >= 2 &&
    result.success &&
    sources.length > 0 &&
    sources.length <= 8 &&
    sources.every((s) => reference.safeParse(s).success) &&
    new Set(sources.map((s) => s.url)).size === sources.length &&
    e.canGenerateFromReview &&
    !read.isPending &&
    rows.every((r) =>
      r.claimIds.every((id) => Number(id.slice(1)) <= sources.length),
    );
  return (
    <div className="space-y-3">
      <h3 className="font-bold">۱. نیاز خواننده و منابع</h3>
      {settings.research === "deep" && (
        <DeepResearch
          enabled={researchEnabled}
          e={e}
          study={study}
          setStudy={(s) => {
            setStudy(s);
            hide([]);
            setRows((list) => list.map((r) => ({ ...r, claimIds: [] })));
          }}
          questions={questions}
          store={store}
          locked={rows.some((r) => r.locked && r.claimIds.length > 0)}
        />
      )}
      {needsResearch && (
        <p role="status">
          تحقیق ناقص است. متن منبع را بخوانید یا از تنظیمات، پیش‌نویس محدود را
          انتخاب کنید.
        </p>
      )}
      <p>طرح پیشنهادی · {typeLabels[kind]}</p>
      <label className="block">
        پرسش اصلی
        <input
          dir="auto"
          className="input w-full"
          value={question}
          maxLength={180}
          onChange={(ev) => ask(ev.target.value)}
        />
      </label>
      <p>در یادداشت نگارش بنویسید این صفحه چه نکتهٔ تازه‌ای دارد.</p>
      <details>
        <summary className="cursor-pointer">
          عبارت‌های سرچ کنسول و پیوندهای داخلی
        </summary>
        <p>{demand.join(" · ") || "دادهٔ جست‌وجو در دسترس نیست."}</p>
        {results.length > 0 && <p>موضوعات جست‌وجو · {results.join(" · ")}</p>}
        {links.map((r) => (
          <p key={r.url}>{r.title}</p>
        ))}
        {!links.length && <p>پیوند مرتبط تأیید نشده است.</p>}
      </details>
      {!found.length && !e.selectedReferences.length && (
        <p className="text-sm">
          برای خواندن منبع، در «معرفی منابع دلخواه» نشانی صفحه را وارد کنید.
          منابع خوانده‌شدهٔ طرح قبلی همین موضوع هم در این بخش نمایش داده
          می‌شوند.
        </p>
      )}
      {e.selectedReferences.length > 0 && (
        <button
          className="btn btn-sm"
          type="button"
          disabled={
            e.badReferences ||
            read.isPending ||
            rows.some((r) => r.locked && r.claimIds.length > 0)
          }
          onClick={() => read.mutate()}
        >
          {read.isPending ? "در حال خواندن…" : "خواندن نشانی‌های انتخاب‌شده"}
        </button>
      )}
      <ReadStatus read={read} />
      {found.map((s) => (
        <details key={s.url}>
          <summary className="cursor-pointer truncate">
            {excluded.includes(s.url)
              ? "کنار گذاشته شد"
              : "c" + (selected.indexOf(s) + 1)}{" "}
            ·{" "}
            {s.proof
              ? new Date(s.proof.at).toLocaleDateString("fa-IR")
              : "بدون تأیید"}{" "}
            · <bdi>{new URL(s.url).hostname.replace(/^www\./, "")}</bdi> ·{" "}
            {s.title}
          </summary>
          <p dir="auto">{s.note}</p>
          <label className="block">
            کاربرد مدرک · مدل، منطقه یا زمان
            <input
              className="input w-full"
              maxLength={180}
              placeholder="نامشخص"
              value={scopes[s.url] ?? ""}
              onChange={(ev) =>
                setScopes({ ...scopes, [s.url]: ev.target.value })
              }
            />
          </label>
          <a href={s.url} target="_blank" rel="noreferrer" className="link">
            {new URL(s.url).hostname}
          </a>{" "}
          · {s.language} · {s.proof?.at.slice(0, 10)}
          <button
            type="button"
            className="btn btn-sm"
            disabled={rows.some((r) => r.locked && r.claimIds.length > 0)}
            onClick={() => {
              hide(
                excluded.includes(s.url)
                  ? excluded.filter((v) => v !== s.url)
                  : [...excluded, s.url],
              );
              setRows(rows.map((r) => ({ ...r, claimIds: [] })));
            }}
          >
            {excluded.includes(s.url) ? "افزودن" : "کنار گذاشتن"}
          </button>
        </details>
      ))}
      <details open={!found.length}>
        <summary className="cursor-pointer">یادداشت دستی · تأییدنشده</summary>
        <label>
          در هر خط نشانی HTTPS و سپس یادداشت ۲۵ تا ۴۸۰ نویسه‌ای بنویسید.
          <textarea
            className="textarea w-full"
            rows={3}
            value={manual}
            onChange={(ev) => notes(ev.target.value)}
          />
        </label>
      </details>
      {selected.length < 3 && (
        <p className="text-sm">
          پوشش منابع محدود است. برای ارزیابی کامل، دست‌کم سه صفحهٔ مرتبط را در
          بخش تحقیق بخوانید.
        </p>
      )}
      <details>
        <summary className="cursor-pointer">لحن برند · اختیاری</summary>
        <label>
          ۳ تا ۵ نمونهٔ تأییدشده، هر خط یک نمونهٔ ۳۰ تا ۵۰۰ نویسه‌ای
          <textarea
            rows={4}
            className="textarea w-full"
            value={voice}
            onChange={(ev) => sample(ev.target.value)}
          />
        </label>
      </details>
      <h3 className="font-bold">۲. عنوان و طرح</h3>
      {titles(topic, e.title, kind, fa).map((t) => (
        <button
          type="button"
          className="btn btn-outline h-auto w-full py-2 text-start whitespace-normal"
          key={t}
          onClick={() => e.setTitle(t)}
        >
          {t}
        </button>
      ))}
      <p>
        عنوان انتخابی در فرم اصلی قابل ویرایش است. با تغییر نوع محتوا، طرح
        جایگزین می‌شود.
      </p>
      <p className="text-sm leading-7">
        هدف متن {range.minWords.toLocaleString("fa-IR")} تا{" "}
        {range.maxWords.toLocaleString("fa-IR")} واژه است. عنوان اصلی H1 است.{" "}
        {outline
          .filter((r) => r.format === "faq" || r.format === "cta")
          .map((r) => r.heading)
          .join(" · ")}
      </p>
      <OutlineEditor
        budget={budget}
        rows={rows}
        setRows={setRows}
        selected={selected}
      />{" "}
      {!ok && (
        <PlanIssue
          settings={settings}
          audience={audience}
          count={sources.length}
          review={e.canGenerateFromReview}
          rows={rows}
          valid={result.success}
        />
      )}
      <button
        type="button"
        className="btn btn-outline w-full"
        disabled={!ok}
        onClick={() => {
          if (result.success && ok)
            approve({ plan: result.data, sources, key: e.planKey });
        }}
      >
        تأیید طرح و منابع
      </button>
    </div>
  );
}

function PlanIssue({
  settings,
  audience,
  count,
  review,
  rows,
  valid,
}: {
  settings: ProjectEditorState["settings"];
  audience: string;
  count: number;
  review: boolean;
  rows: Plan["outline"];
  valid: boolean;
}) {
  return (
    <p role="status">
      {optionsError(settings) ??
        (!audience.trim()
          ? "مخاطب را مشخص کنید."
          : !count || count > 8
            ? "بین یک تا هشت منبع انتخاب کنید."
            : !review
              ? "بررسی موضوع را کامل کنید."
              : rows.filter((r) => r.level === 2).length < 2
                ? "حداقل دو بخش اصلی با تیتر H2 لازم است."
                : !valid
                  ? "یادداشت، نمونه‌های لحن و هدف هر بخش را بررسی کنید."
                  : "نشانی و متن منابع را بررسی کنید.")}
    </p>
  );
}
