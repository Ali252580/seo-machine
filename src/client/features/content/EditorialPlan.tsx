import { OutlineEditor } from "./OutlineEditor";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  inferIntent,
  intent,
  patterns,
  planSchema,
  reference,
  suggestedOutline,
  titles,
  type Plan,
  type Intent,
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
}: {
  e: ProjectEditorState;
  approve: (x?: Prepared) => void;
  prepared?: Prepared;
}) {
  const fa = e.project?.languageCode ?? "fa";
  const topic = e.keyword.trim();
  const [kind, setKind] = useState<Intent>(
    e.targetPage
      ? "refresh"
      : e.kind === "page"
        ? "service"
        : inferIntent(topic + " " + e.title),
  );
  const [audience, aud] = useState("");
  const [question, ask] = useState(topic);
  const [voice, sample] = useState("");
  const [rows, setRows] = useState(() => suggestedOutline(kind, fa, topic));
  const [translation, translate] = useState("");
  const [manual, notes] = useState("");
  const [excluded, hide] = useState<string[]>([]);
  const [scopes, setScopes] = useState<Record<string, string>>({});
  const [extra, add] = useState<LiveInput["sources"]>([]);
  const read = useMutation({
    retry: false,
    mutationFn: () =>
      studySources(e.queryClient, e.projectId, topic, [], {
        selected: e.selectedReferences,
        translatedTopic: translation.trim() || undefined,
      }),
    onSuccess: (r) => {
      setRows((list) => list.map((row) => ({ ...row, claimIds: [] })));
      add((previous) => [
        ...previous,
        ...r.references.flatMap((v) => {
          const s = reference.safeParse(v.editorial);
          return s.success ? [s.data] : [];
        }),
      ]);
    },
  });
  const refs =
    e.ready?.reading?.references ?? e.sharedStudy?.reading.references ?? [];
  const seen = new Set<string>();
  const found = [...extra, ...refs.map((r) => r.editorial)].flatMap((r) => {
    const s = reference.safeParse(r);
    if (!s.success || seen.has(s.data.url)) return [];
    seen.add(s.data.url);
    return [s.data];
  });
  const selected = found.filter((s) => !excluded.includes(s.url));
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
  const result = planSchema.safeParse({
    intent: kind,
    locale: fa,
    question,
    audience,
    value: e.brief,
    outline: rows,
    action: e.targetPage
      ? "refresh"
      : e.canGenerateFromReview
        ? "new"
        : "needs_input",
    voice: voice.trim().split(/\n+/).filter(Boolean),
    demand,
    results,
    links,
    revision: String(e.topicReview.submittedAt),
    approved: true,
  });
  if (prepared)
    return (
      <div className="rounded-lg bg-base-200 p-3">
        <strong>طرح تأیید شد · {patterns[prepared.plan.intent][0]}</strong>
        <p>
          {prepared.plan.outline.length} زیرعنوان و {prepared.sources.length}{" "}
          منبع
        </p>
        <button className="btn btn-sm" type="button" onClick={() => approve()}>
          ویرایش طرح
        </button>
      </div>
    );
  if (!topic) return <p>ابتدا عبارت هدف مقاله را وارد کنید.</p>;
  const ok =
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
      <label className="block">
        نوع محتوا
        <select
          className="select w-full"
          disabled={rows.some((r) => r.locked)}
          value={kind}
          onChange={(ev) => {
            const k = intent.parse(ev.target.value);
            setKind(k);
            setRows(suggestedOutline(k, fa, topic));
          }}
        >
          {intent.options.map((k) => (
            <option key={k} value={k}>
              {patterns[k][0]}
            </option>
          ))}
        </select>
      </label>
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
      <label className="block">
        مخاطب
        <input
          dir="auto"
          className="input w-full"
          value={audience}
          maxLength={180}
          onChange={(ev) => aud(ev.target.value)}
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
      {e.selectedReferences.length > 0 && (
        <label className="block">
          عبارت معادل برای منابع زبان دیگر · اختیاری
          <input
            dir="auto"
            className="input w-full"
            value={translation}
            maxLength={90}
            onChange={(ev) => translate(ev.target.value)}
          />
        </label>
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
      {(read.isError || (read.isSuccess && !extra.length)) && (
        <p role="status">متن مرتبطی از نشانی‌ها تأیید نشد.</p>
      )}
      {found.map((s) => (
        <details key={s.url}>
          <summary className="cursor-pointer truncate">
            {excluded.includes(s.url)
              ? "کنار گذاشته شد"
              : "c" + (selected.indexOf(s) + 1)}{" "}
            · {s.title}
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
      <OutlineEditor rows={rows} setRows={setRows} selected={selected} />{" "}
      {!ok && (
        <p role="status">
          {!audience.trim()
            ? "مخاطب را مشخص کنید."
            : !sources.length || sources.length > 8
              ? "بین یک تا هشت منبع انتخاب کنید."
              : !e.canGenerateFromReview
                ? "بررسی موضوع را کامل کنید."
                : !result.success
                  ? "یادداشت، نمونه‌های لحن و هدف هر بخش را بررسی کنید."
                  : "نشانی و متن منابع را بررسی کنید."}
        </p>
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

function researchContext(e: ProjectEditorState) {
  const gsc = e.research?.searchConsole;
  const demand =
    gsc?.status === "connected"
      ? [
          ...new Set(
            gsc.rows
              .map((r) => r.keys?.[0] ?? "")
              .filter((s) => s && s.length <= 180 && !s.startsWith("http")),
          ),
        ].slice(0, 8)
      : [];
  const links = (e.research?.internalLinks ?? [])
    .flatMap((r) => {
      const link = planSchema.shape.links.element.safeParse(
        r.editorial && {
          url: r.editorial.url,
          title: r.editorial.title,
          proof: r.editorial.proof,
        },
      );
      return link.success ? [link.data] : [];
    })
    .slice(0, 8);
  const results = (e.ready?.serp ?? e.sharedStudy?.search.items ?? [])
    .slice(0, 8)
    .flatMap((r) =>
      r.title
        ? [
            r.title
              .replace(/[<>\r\n]/g, " ")
              .trim()
              .slice(0, 175),
          ]
        : [],
    )
    .filter(Boolean);
  return { demand, links, results };
}
