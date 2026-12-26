import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  WandSparkles,
  SlidersHorizontal,
  Files,
  FolderInput,
  ListTree,
  BookOpen,
  SearchCheck,
  ChevronDown,
} from "lucide-react";
import { BlueprintEditor } from "./BlueprintEditor";
import { buildBlueprint } from "./buildBlueprint";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import type { useClusterMap } from "./useClusterMap";
import { ClusterInputs } from "./ClusterInputs";
import { pillarSeed } from "@/shared/googleContentIdeas";

type MapState = ReturnType<typeof useClusterMap>;
const tools = [
  ["pages", "صفحات سایت", Files],
  ["sources", "ورود صفحات و فایل", FolderInput],
  ["plans", "برنامهٔ کلمات", BookOpen],
  ["suggestions", "پیشنهادها", ListTree],
  ["compare", "مقایسه در گوگل", SearchCheck],
] as const;
export type Tool = (typeof tools)[number][0];
export function ClusterBuilder({
  map,
  children,
  setResearching,
}: {
  map: MapState;
  children: ReactNode;
  setResearching: (running: boolean) => void;
}) {
  const client = useQueryClient();
  const [tool, setTool] = useState<Tool>();
  const [advanced, setAdvanced] = useState(false);
  const [stage, setStage] = useState("");
  const { projectId, clusters, info, pillar, group, selected, editingUrl } =
    map;
  const keyword = info.topic;
  const run = useMutation({
    retry: false,
    mutationFn: async () => {
      map.begin();
      setTool(undefined);
      setAdvanced(false);
      setResearching(true);
      return buildBlueprint(
        client,
        projectId,
        keyword.trim() || (pillar ? pillarSeed(pillar).slice(0, 100) : ""),
        {
          groups: clusters,
          inventory: map.pages,
          working: group,
          ideas: info.ideas,
        },
        setStage,
      );
    },
    onSuccess: (result) => {
      map.integrate(result, result);
      setTool(undefined);
    },
    onSettled: () => {
      setResearching(false);
      void client.invalidateQueries({ queryKey: ["billing-account"] });
    },
  });
  if (!map.query.data?.canManage) return null;
  const blocked = map.cannotEdit || run.isPending;
  const started = !!(
    pillar ||
    info.result ||
    info.ideas.length ||
    editingUrl ||
    selected.length
  );
  const active = started || !!keyword;
  return (
    <section
      ref={map.builder}
      id="cluster-builder"
      className="scroll-mt-4 space-y-4 rounded-2xl border border-base-300 bg-base-100 p-3 sm:p-4 shadow-sm"
    >
      {started && (
        <h2 className="font-bold">
          {editingUrl ? "ویرایش گروه" : "پیش‌نویس گروه جدید"}
        </h2>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!blocked && keyword.trim().length !== 1) run.mutate();
        }}
        className="space-y-2"
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            aria-label="موضوع پیلار"
            className="input w-full min-w-0 sm:flex-1 h-12 rounded-xl bg-base-200/40 text-sm"
            aria-describedby="cluster-help"
            maxLength={100}
            disabled={blocked}
            placeholder={pillar ? pillarSeed(pillar) : "موضوع پیلار (اختیاری)"}
            value={keyword}
            onChange={(e) =>
              map.update({ topic: e.target.value, result: undefined })
            }
          />
          <button
            className="btn btn-primary h-12 rounded-xl px-5 shadow-sm"
            disabled={blocked || keyword.trim().length === 1}
          >
            <WandSparkles size={18} />
            {run.isPending
              ? "در حال تحقیق…"
              : started
                ? "تکمیل خودکار پیش‌نویس"
                : "ساخت خودکار پیلار و کلاستر"}
          </button>
        </div>
        <div className="flex flex-wrap gap-1 items-center justify-between">
          <p
            id="cluster-help"
            className="text-xs leading-5 text-base-content/75"
          >
            برای انتخاب خودکار موضوع بر اساس صفحات سایت و جست‌وجوها، کادر را
            خالی بگذارید. هر اجرا اعتبار مصرف می‌کند.
          </p>
          <button
            type="button"
            className="btn btn-ghost btn-sm min-h-10 rounded-xl text-xs font-semibold text-primary"
            disabled={blocked}
            aria-expanded={advanced}
            onClick={() => setAdvanced(!advanced)}
          >
            <SlidersHorizontal size={14} />
            تنظیمات اختیاری
            <ChevronDown size={14} className={advanced ? "rotate-180" : ""} />
          </button>
        </div>
      </form>
      {(active ||
        advanced ||
        run.isPending ||
        !!run.error ||
        !!map.validationError) && (
        <fieldset disabled={blocked} className="min-w-0 space-y-3">
          {advanced && (
            <>
              <div
                className={
                  "grid gap-1.5 grid-cols-2 " +
                  (pillar ? "sm:grid-cols-5" : "sm:grid-cols-4")
                }
                role="group"
                aria-label="ابزارهای همین پیش‌نویس"
              >
                {tools.map(([id, label, Icon]) =>
                  id === "compare" && !pillar ? null : (
                    <button
                      type="button"
                      key={id}
                      className={
                        "btn btn-sm h-auto min-h-10 text-xs px-2 " +
                        (tool === id ? "btn-primary" : "btn-soft")
                      }
                      aria-expanded={tool === id}
                      onClick={() => setTool(tool === id ? undefined : id)}
                    >
                      <Icon className="size-4 shrink-0" />
                      {label}
                    </button>
                  ),
                )}
              </div>
              {tool && (
                <div className="min-w-0 rounded-xl bg-base-200/50 p-3 space-y-3 text-sm">
                  <div className="max-h-[55vh] overflow-y-auto space-y-3">
                    <ClusterInputs
                      map={map}
                      tool={tool}
                      done={() => {
                        setTool(undefined);
                        setAdvanced(false);
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => {
                      setTool(undefined);
                      setAdvanced(false);
                    }}
                  >
                    <ChevronDown size={15} />
                    بازگشت به پیش‌نویس
                  </button>
                </div>
              )}
            </>
          )}
          {run.isPending && (
            <p role="status" className="bg-primary/5 rounded-xl p-3 text-sm">
              <span className="loading loading-spinner loading-sm" /> {stage}
            </p>
          )}
          {run.error && (
            <p role="alert">
              {getStandardErrorMessage(
                run.error,
                "تحقیق کامل نشد. انتخاب‌های شما حفظ شدند.",
              )}
            </p>
          )}
          {started && (
            <div
              id="cluster-editor"
              className="scroll-mt-4 flex flex-wrap gap-2 items-center text-xs rounded-xl bg-primary/5 p-3"
            >
              <strong className="text-sm">پیش‌نویس</strong>
              <span>
                {pillar ? "پیلار · " + pillar.title : "پیلار انتخاب نشده"}
              </span>
              <span className="badge badge-sm">
                {selected.length.toLocaleString("fa")} پشتیبان
              </span>
              <span className="badge badge-sm">
                {info.ideas.length.toLocaleString("fa")} موضوع نگارش
              </span>
            </div>
          )}
          {started && <BlueprintEditor map={map} />}
          {map.validationError && (
            <p role="alert" className="text-error text-sm">
              {map.validationError}
            </p>
          )}
          {active && children}
        </fieldset>
      )}
    </section>
  );
}
