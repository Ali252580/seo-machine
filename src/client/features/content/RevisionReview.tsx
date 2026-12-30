import { z } from "zod";
import { useEffect, useState } from "react";
function readablePath(raw: string) {
  try {
    return decodeURI(new URL(raw).pathname).slice(-95);
  } catch {
    return "مشاهدهٔ صفحه";
  }
}
const readRevisionPage = async (args: {
  data: { projectId: string; url: string };
}) => (await import("@/serverFunctions/projectContext")).readRevisionPage(args);
import {
  applyRevision,
  versionSchema,
  factChanges,
  linkChanges,
  mapTargets,
  type Edit,
} from "@/shared/siteRevisions";
import { getContentClusters } from "@/serverFunctions/contentClusters";

import { reliableSections } from "@/shared/siteProfile";
import type { ProjectContextData } from "../projects/project-context/shared";
import { useMutation } from "@tanstack/react-query";

const draftSchema = z
  .object({
    content: z.string(),
    keyword: z.string().optional(),
    title: z.string().optional(),
  })
  .passthrough();
type Change = {
  key: string;
  title: string;
  html: string;
  raw: string | null;
  edit: Edit;
  url?: string;
};
type Input = { previous: string; current: string; urls: string[] };
const prefix = (id: string) => "site-revisions:" + id + ":";
async function scan(projectId: string, input: Input, single?: string) {
  const changes: Change[] = [];
  const map = await getContentClusters({ data: { projectId } });
  const urls = new Set(input.urls);
  const { articleDraftKey } = await import("./useArticleDraft");
  const keys = [
    articleDraftKey(projectId),
    articleDraftKey(projectId, undefined, true),
  ];
  if (!single)
    for (const key of Object.keys(localStorage)) {
      const base = keys.find((k) => key === k || key.startsWith(k + ":"));
      if (!base) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      let draft: z.infer<typeof draftSchema>;
      try {
        draft = draftSchema.parse(JSON.parse(raw));
      } catch {
        continue;
      }
      if (typeof draft?.content !== "string" || !draft.content) continue;
      const html: string = draft.content;
      const path = key.slice(base.length + 1);
      const source = path.startsWith("draft:") ? "" : path;
      const edits = [
        ...factChanges(html, input.previous, input.current),
        ...linkChanges(
          html,
          mapTargets(map.clusters, source, String(draft.keyword ?? "")),
          map.domain ?? "",
          source,
        ),
      ];
      for (const edit of edits)
        changes.push({
          key,
          raw,
          html,
          edit,
          title: String(draft.title || draft.keyword || "پیش‌نویس"),
        });
    }
  for (const g of map.clusters)
    for (const p of [g.pillar, ...g.pages]) urls.add(p.url);
  let failed = 0;
  const list = single ? [single] : [...urls];
  for (let i = 0; i < list.length; i += 3) {
    await Promise.all(
      list.slice(i, i + 3).map(async (url) => {
        try {
          const page = await readRevisionPage({ data: { projectId, url } });
          const key = prefix(projectId) + url;
          const raw = page.raw;
          const saved = raw ? versionSchema.parse(JSON.parse(raw)) : null;
          if (saved && saved.original !== page.html) {
            failed++;
            return;
          }
          const html: string = saved?.html ?? page.html;
          const edits = [
            ...factChanges(html, input.previous, input.current),
            ...page.changes
              .filter(
                (e) => !saved?.applied?.some((x: Edit) => x.url === e.url),
              )
              .map((e) => {
                const offset = (saved?.applied ?? []).reduce(
                  (n: number, x: Edit) =>
                    n +
                    (x.start < e.start ? x.after.length - x.before.length : 0),
                  0,
                );
                return { ...e, start: e.start + offset, end: e.end + offset };
              }),
          ];
          for (const edit of edits)
            if (html.slice(edit.start, edit.end) === edit.before)
              changes.push({
                key,
                raw,
                html,
                edit,
                url,
                title: readablePath(url) || "صفحهٔ اصلی",
              });
        } catch {
          failed++;
        }
      }),
    );
  }
  return { changes, failed };
}
async function approve(projectId: string, c: Change) {
  if (c.url) {
    await (
      await import("@/serverFunctions/projectContext")
    ).approvePageRevision({
      data: { projectId, url: c.url, snapshot: c.html, edit: c.edit },
    });
    return;
  }
  if (localStorage.getItem(c.key) !== c.raw) throw new Error();
  const html = applyRevision(c.html, c.html, c.edit);
  const data = draftSchema.parse(JSON.parse(c.raw ?? "null"));
  const next = { ...data, content: html };
  const value = JSON.stringify(next);
  localStorage.setItem(c.key, value);
  if (localStorage.getItem(c.key) !== value) throw new Error();
}
export function RevisionReview({
  projectId,
  single,
  input,
}: {
  projectId: string;
  single?: string;
  input?: Input;
}) {
  const [items, set] = useState<Change[]>([]);
  const [history, show] = useState<(Edit & { source: string })[]>([]);
  const [message, setMessage] = useState("");
  const check = useMutation({
    mutationFn: (params: Input) => scan(projectId, params, single),
    onSuccess: (r) => set(r.changes),
  });
  const save = useMutation({
    mutationFn: (c: Change) => approve(projectId, c),
    onSuccess: (_, c) => {
      set((list) => list.filter((x) => x.key !== c.key));
      setMessage("نسخه ذخیره شد. برای پیشنهاد بعدی دوباره بررسی کنید.");
    },
  });
  const { mutate } = check;
  useEffect(() => {
    if (input) {
      set([]);
      setMessage("");
      mutate(input);
    }
  }, [input, mutate]);
  useEffect(() => {
    let active = true;
    void import("@/serverFunctions/projectContext")
      .then((m) => m.getSavedReviews({ data: { projectId } }))
      .then((rows) => {
        if (active) show(rows.filter((e) => !single || e.source === single));
      })
      .catch(() => {
        if (active) setMessage("خواندن نسخه‌های پروژه ممکن نیست.");
      });
    return () => {
      active = false;
    };
  }, [projectId, single, save.isSuccess]);
  return (
    <div className="space-y-2 py-2 text-sm leading-7">
      <button
        className="btn btn-outline min-h-11"
        disabled={check.isPending || save.isPending}
        onClick={() => {
          set([]);
          mutate(input ?? { previous: "", current: "", urls: [] });
        }}
      >
        {check.isPending
          ? "در حال بررسی متن و لینک‌ها…"
          : single
            ? "پیشنهاد پیوند روی متن موجود"
            : "بازبینی صفحات و پیش‌نویس‌ها"}
      </button>
      {check.isSuccess && !items.length && !message && (
        <p role="status">پیشنهاد قابل اعمالی در متن‌های بررسی‌شده پیدا نشد.</p>
      )}
      {!!check.data?.failed && (
        <p>
          {check.data.failed.toLocaleString("fa")} صفحه در دسترس نبود یا نسبت به
          نسخهٔ ذخیره‌شده تغییر کرده است.
        </p>
      )}
      {check.isError && <p role="alert">بررسی کامل نشد. دوباره تلاش کنید.</p>}
      {save.isError && (
        <p role="alert">
          ذخیره نشد. متن یا فضای ذخیره‌سازی را بررسی کنید و دوباره تلاش کنید.
        </p>
      )}
      <p role="status">{message}</p>
      {items.map((c, i) => (
        <div key={i} className="border-s-2 border-primary ps-3 break-words">
          <strong>{c.title}</strong> · {c.edit.reason}
          <p>قبل‌ — {c.edit.before}</p>
          {c.edit.url && (
            <p className="text-xs text-base-content/70 break-words">
              مقصد‌ · {readablePath(c.edit.url)}
            </p>
          )}
          <p>
            بعد‌ —{" "}
            {c.edit.url ? (
              <a
                className="link link-primary"
                href={c.edit.url.replaceAll("&amp;", "&")}
                target="_blank"
                rel="noreferrer"
              >
                {c.edit.before}
              </a>
            ) : (
              c.edit.after
            )}
          </p>
          <button
            className="btn btn-primary min-h-11"
            disabled={save.isPending}
            onClick={() => save.mutate(c)}
          >
            {c.url
              ? "تأیید و ذخیره در پروژه"
              : "تأیید و ذخیره در پیش‌نویس محلی"}
          </button>
          <button
            className="btn btn-ghost min-h-11"
            disabled={save.isPending}
            onClick={() => set(items.filter((x) => x !== c))}
          >
            رد
          </button>
        </div>
      ))}
      {!!history.length && (
        <details>
          <summary>
            اصلاحات ذخیره‌شدهٔ پروژه ({history.length.toLocaleString("fa")})
          </summary>
          {history.map((e, i) => (
            <p key={i} className="break-words">
              <a
                className="link"
                href={e.source}
                target="_blank"
                rel="noreferrer"
              >
                صفحهٔ مبدأ
              </a>{" "}
              · {e.before} ←{" "}
              {e.url ? (
                <a
                  className="link link-primary"
                  href={e.url.replaceAll("&amp;", "&")}
                  target="_blank"
                  rel="noreferrer"
                >
                  {e.before}
                </a>
              ) : (
                e.after
              )}
              <button
                className="btn btn-ghost min-h-11"
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(e.after);
                    setMessage(
                      "اصلاح تأییدشده کپی شد. آن را در ویرایشگر کد وردپرس جای‌گذاری کنید.",
                    );
                  } catch {
                    setMessage("دسترسی به کلیپ‌بورد برقرار نیست.");
                  }
                }}
              >
                کپی اصلاح برای وردپرس
              </button>
            </p>
          ))}
        </details>
      )}
    </div>
  );
}
export function revisionInput(
  before: ProjectContextData,
  after: ProjectContextData,
  key: string,
) {
  const previous =
    reliableSections(before.sections, before.profile).find((s) => s.key === key)
      ?.content ??
    before.sections.find((s) => s.key === key)?.content ??
    "";
  const current = after.sections.find((s) => s.key === key)?.content ?? "";
  return {
    previous,
    current,
    urls: [
      ...after.keyPages.map((p) => p.url),
      ...(after.profile?.pages.map((p) => p.url) ?? []),
    ],
  };
}
