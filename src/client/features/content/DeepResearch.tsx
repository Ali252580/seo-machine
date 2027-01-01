import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { reference } from "@/shared/editorial";
import {
  coverage,
  labels,
  savedStudy,
  type Study,
} from "@/shared/articleEvidence";
import { researchCap } from "@/shared/articleOptions";
import {
  applyBillingMarkupUsd,
  AUTUMN_SEO_DATA_CREDITS_PER_USD,
} from "@/shared/billing";
import { discoverArticleSources } from "@/serverFunctions/articleResearch";
import { studySources } from "./researchQueries";
import type { ProjectEditorState } from "./useProjectEditor";

export function recoverStudy(key: string) {
  try {
    return savedStudy.safeParse(JSON.parse(localStorage.getItem(key) ?? "null"))
      .data;
  } catch {
    return undefined;
  }
}
export function DeepResearch({
  e,
  study,
  setStudy,
  questions,
  store,
  locked,
  enabled,
}: {
  e: ProjectEditorState;
  study?: Study;
  setStudy: (s: Study) => void;
  questions: string[];
  store: string;
  locked: boolean;
  enabled: boolean;
}) {
  const [stage, phase] = useState("");
  const cancelled = useRef(false);
  const key = store + ":pending";
  const [pending, resume] = useState(() => {
    try {
      return !!localStorage.getItem(key);
    } catch {
      return false;
    }
  });
  const run = useMutation({
    retry: false,
    mutationFn: async () => {
      cancelled.current = false;
      const keyword = e.keyword.trim();
      const id = localStorage.getItem(key) ?? crypto.randomUUID();
      localStorage.setItem(key, id);
      resume(true);
      phase("جست‌وجو و تطبیق منابع");
      const web = await discoverArticleSources({
        data: {
          requestId: id,
          projectId: e.projectId,
          keyword,
          questions,
          cap: researchCap,
        },
      });
      if (cancelled.current) return;
      phase("خواندن متن و بررسی پوشش پرسش‌ها");
      const data = await studySources(
        e.queryClient,
        e.projectId,
        keyword,
        web.items,
        e.selectedReferences,
      );
      if (cancelled.current) return;
      const sources = data.references
        .flatMap((v) => {
          const s = reference.safeParse(v.editorial);
          return s.success ? [s.data] : [];
        })
        .slice(0, 8);
      const research = {
        ...coverage(questions, sources),
        id,
        at: web.at,
        questions,
        queries: web.queries,
        urls: web.items.map((v) => v.url).slice(0, 20),
      };
      const result = savedStudy.parse({
        research,
        sources,
        credits: web.credits,
      });
      localStorage.setItem(store, JSON.stringify(result));
      setStudy(result);
      localStorage.removeItem(key);
      resume(false);
    },
    onSettled: () => phase(""),
  });
  const amount = Math.ceil(
    applyBillingMarkupUsd(researchCap) * AUTUMN_SEO_DATA_CREDITS_PER_USD,
  );
  return (
    <div className="min-w-0 space-y-2 rounded-xl border border-base-300 p-3">
      <strong>تحقیق عمیق</strong>
      {enabled ? (
        <>
          <p>
            جست‌وجو در وب و خواندن منابع · سقف {amount.toLocaleString("fa-IR")}{" "}
            اعتبار از شارژ اکانت. هزینهٔ نگارش جداست.
          </p>
          <button
            className="btn btn-primary h-auto min-h-11 w-full py-2"
            type="button"
            disabled={
              run.isPending ||
              locked ||
              e.badReferences ||
              !e.canGenerateFromReview
            }
            onClick={() => run.mutate()}
          >
            {stage ||
              (pending
                ? "بازیابی همین تحقیق"
                : study
                  ? "تحقیق تازه با هزینهٔ جداگانه"
                  : "شروع تحقیق عمیق")}
          </button>
          {run.isPending && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                cancelled.current = true;
                phase("توقف پس از مرحلهٔ جاری");
              }}
            >
              توقف پس از این مرحله
            </button>
          )}
        </>
      ) : (
        <p>
          جست‌وجوی جدید در این پروژه فعال نیست. از متن منابع خوانده‌شده یا
          نشانی‌های انتخابی استفاده کنید.
        </p>
      )}
      {run.isError && (
        <p role="alert">
          تحقیق کامل نشد. اجرای پرداخت‌شده تکرار نمی‌شود. برای ادامه می‌توانید
          منابع را مستقیماً انتخاب کنید.
        </p>
      )}
      <details>
        <summary className="cursor-pointer">برنامهٔ تحقیق و پرسش‌ها</summary>
        {questions.map((q) => (
          <p key={q} dir="auto">
            {q}
          </p>
        ))}
      </details>
      {study && (
        <details>
          <summary className="cursor-pointer">
            {labels[study.research.state]} ·{" "}
            {study.sources.length.toLocaleString("fa-IR")} صفحه ·{" "}
            {new Date(study.research.at).toLocaleDateString("fa-IR")}
          </summary>
          <p>مصرف ثبت‌شده {study.credits.toLocaleString("fa-IR")} اعتبار</p>
          {study.research.queries.map((s, i) => (
            <p key={i} dir="auto">
              {s}
            </p>
          ))}
          {study.research.gaps.map((s) => (
            <p key={s}>نیازمند شاهد · {s}</p>
          ))}
          {study.research.urls
            .filter((url) => !study.sources.some((s) => s.url === url))
            .map((s) => (
              <p key={s}>
                <bdi>{new URL(s).hostname}</bdi> · فقط نتیجهٔ جست‌وجو
              </p>
            ))}
        </details>
      )}
    </div>
  );
}
