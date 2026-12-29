import { keys as typedKeys } from "remeda";
import { PillarAdvisor } from "@/client/features/content/PillarAdvisor";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";
import { cachedKeywordOverlap } from "./keywordOverlap";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Modal } from "@/client/components/Modal";
import type { SavedKeywordRow } from "@/types/keywords";
import { createKeywordPlan } from "@/serverFunctions/keywordPlans";
import {
  goals,
  type Goal,
  formats,
  suggestPillar,
  groupKeywords,
} from "@/shared/keywordStrategy";
import { planAssignments, type Assignment } from "@/shared/keywordPlan";
import { phraseKey } from "@/shared/iranKeywordResearch";

export function KeywordPlanBuilder({
  projectId,
  rows,
  initialPillarId,
  onClose,
  onCreated,
}: {
  projectId: string;
  rows: SavedKeywordRow[];
  initialPillarId?: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const client = useQueryClient();
  const terms = [
    ...new Map(rows.map((row) => [phraseKey(row.keyword), row])).values(),
  ];
  const [pillar, setPillar] = useState(
    () => terms.find((t) => t.id === initialPillarId) ?? suggestPillar(terms),
  );
  const project = useProjectMarket(projectId);
  const ordered = [pillar, ...terms.filter((term) => term.id !== pillar.id)];
  const hints = cachedKeywordOverlap(client, projectId, project, ordered);
  const [mapping, setMapping] = useState(() => groupKeywords(terms, pillar));
  const [types, setTypes] = useState<Record<string, Assignment["format"]>>({});
  const [goal, setGoal] = useState<Goal>("growth");
  const groups = planAssignments(terms, pillar.id, mapping, types);
  const heads = groups.map((group) => terms.find((t) => t.id === group.head)!);
  const skipped = terms.filter((t) => !mapping[t.id]).length;
  const mixed = rows.some(
    (row) =>
      row.locationCode !== pillar.locationCode ||
      row.languageCode !== pillar.languageCode,
  );
  const save = useMutation({
    mutationFn: () => createKeywordPlan({ data: { projectId, goal, groups } }),
    onSuccess: async (result) => {
      if (result.status === "exists") {
        await client.invalidateQueries({
          queryKey: ["keywordPlans", projectId],
        });
        toast.info(
          "برنامهٔ این پیلار از قبل وجود دارد. همان برنامه را در نقشه بررسی کنید.",
        );
        onCreated(pillar.id);
        return;
      }
      if (result.status !== "created") {
        toast.error(
          "انتخاب‌ها را دوباره بررسی کنید. عبارت‌ها باید در همین پروژه و یک بازار ذخیره شده باشند.",
        );
        return;
      }
      await client.invalidateQueries({ queryKey: ["keywordPlans", projectId] });
      toast.success("برنامه ذخیره شد. پیش‌نویس گروه را در نقشه بررسی کنید.");
      onCreated(pillar.id);
    },
    onError: () => toast.error("ذخیرهٔ برنامه انجام نشد. دوباره تلاش کنید."),
  });
  function assign(id: string, target: string) {
    const next = { ...mapping, [id]: target };
    // Moving a page also moves its secondary phrases. Excluding it restores those phrases for review.
    if (mapping[id] === id && id !== target) {
      for (const term of terms)
        if (term.id !== id && mapping[term.id] === id)
          next[term.id] = target || term.id;
    }
    setMapping(next);
  }
  return (
    <Modal
      labelledBy="plan-builder"
      maxWidth="max-w-3xl"
      onClose={save.isPending ? undefined : onClose}
    >
      <h2 className="text-lg font-bold" id="plan-builder">
        ساخت برنامهٔ پیلار و کلاستر
      </h2>
      <p className="text-sm leading-6">
        عبارت‌های هم‌هدف را در یک صفحه بگنجانید. برای نیازهای متفاوت صفحهٔ جدا
        انتخاب کنید.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1">
          عبارت پیلار
          <select
            className="select w-full min-w-0"
            value={pillar.id}
            onChange={(event) => {
              const primary = terms.find(
                (row) => row.id === event.target.value,
              )!;
              setPillar(primary);
              setMapping(groupKeywords(terms, primary));
              setTypes({});
            }}
          >
            {terms.map((term) => (
              <option key={term.id} value={term.id}>
                {term.keyword}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          هدف محتوا
          <select
            className="select w-full"
            value={goal}
            onChange={(e) =>
              setGoal(
                typedKeys(goals).find((key) => key === e.target.value) ?? goal,
              )
            }
          >
            {Object.entries(goals).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs leading-6 opacity-75">
        با تغییر پیلار، گروه‌بندی پیشنهادی از نو ساخته می‌شود.
      </p>
      {!mixed && (
        <PillarAdvisor
          key={projectId + ":" + pillar.id}
          projectId={projectId}
          keyword={pillar.keyword}
        />
      )}
      {mixed && <p role="alert">عبارت‌های یک کشور و زبان را انتخاب کنید.</p>}
      <ul className="divide-y divide-base-300">
        {ordered.map((term) => {
          const hint = hints.get(term.id);
          const group = groups.find((g) => g.head === term.id);
          return (
            <li
              key={term.id}
              className="grid items-center gap-2 py-3 sm:grid-cols-[1fr_12rem_10rem]"
            >
              <div className="min-w-0 break-words">
                <bdi>{term.keyword}</bdi>
                {hint && (
                  <div className="text-xs leading-6 text-primary">
                    در ۱۰ نتیجهٔ اول گوگل، {hint.count.toLocaleString("fa-IR")}{" "}
                    نشانی مشترک با «<bdi>{hint.phrase}</bdi>» دیده شد. امکان
                    ادغام را بررسی کنید.
                  </div>
                )}
                {term.searchVolume != null && (
                  <div className="text-xs text-base-content/65">
                    حجم ماهانه {term.searchVolume.toLocaleString("fa-IR")}
                  </div>
                )}
              </div>
              {term.id === pillar.id ? (
                <span className="badge badge-primary">پیلار</span>
              ) : (
                <select
                  aria-label={"گروه " + term.keyword}
                  className="select select-sm w-full min-w-0"
                  value={mapping[term.id]}
                  onChange={(e) => assign(term.id, e.target.value)}
                >
                  <option value="">کنار بگذار</option>
                  <option value={term.id}>صفحهٔ پشتیبان مستقل</option>
                  {heads
                    .filter((head) => head.id !== term.id)
                    .map((head) => (
                      <option key={head.id} value={head.id}>
                        زیرمجموعهٔ {head.keyword}
                      </option>
                    ))}
                </select>
              )}
              {group && (
                <select
                  aria-label={"نوع صفحهٔ " + term.keyword}
                  className="select select-sm w-full"
                  value={group.format}
                  onChange={(e) =>
                    setTypes({
                      ...types,
                      [term.id]:
                        typedKeys(formats).find(
                          (key) => key === e.target.value,
                        ) ?? group.format,
                    })
                  }
                >
                  {Object.entries(formats).map(([key, title]) => (
                    <option key={key} value={key}>
                      {title}
                    </option>
                  ))}
                </select>
              )}
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-base-300 bg-base-100 py-2">
        <span className="text-xs">
          ۱ پیلار · {(groups.length - 1).toLocaleString("fa-IR")} صفحهٔ پشتیبان
          · {(skipped + rows.length - terms.length).toLocaleString("fa-IR")}{" "}
          کنار گذاشته‌شده
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={save.isPending}
            onClick={onClose}
          >
            انصراف
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={save.isPending || mixed}
            onClick={() => save.mutate()}
          >
            {save.isPending
              ? "در حال ذخیره…"
              : "ذخیره و ادامه در پیلار و کلاستر"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
