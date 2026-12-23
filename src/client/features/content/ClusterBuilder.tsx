import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Network } from "lucide-react";
import { useEffect } from "react";
import { BlueprintEditor } from "./BlueprintEditor";
import { buildBlueprint, type Blueprint } from "./buildBlueprint";
import { mergeDiscoveredPages } from "@/shared/contentClusters";
import type { useClusterMap } from "./useClusterMap";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
type MapState = ReturnType<typeof useClusterMap>;
export function ClusterBuilder({ map }: { map: MapState }) {
  const client = useQueryClient();
  const [keyword, setKeyword] = useState("");
  useEffect(() => {
    const target = map.researchTopic;
    target.current = setKeyword;
    return () => {
      target.current = null;
    };
  }, [map.researchTopic]);
  const [stage, setStage] = useState("");
  const [draft, setDraft] = useState<Blueprint & { revision: number }>();
  const [base, setBase] = useState("");
  const { projectId, clusters } = map;
  const run = useMutation({
    retry: false,
    mutationFn: async () => {
      const original = JSON.stringify(clusters);
      const result = await buildBlueprint(
        client,
        projectId,
        keyword.trim(),
        { groups: clusters, inventory: map.pages },
        setStage,
      );
      return { result, original };
    },
    onSuccess: ({ result, original }) => {
      setBase(original);
      setDraft({ ...result, revision: Date.now() });
      setKeyword(result.keyword);
      map.setPages((current) =>
        mergeDiscoveredPages([...current, ...result.list]),
      );
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["billing-account"] });
    },
  });
  const blocked = !!(
    map.cannotEdit ||
    map.pillarUrl ||
    map.draft ||
    map.selected.length
  );
  return (
    <section
      id="cluster-builder"
      className="space-y-3 rounded-2xl border border-primary/25 bg-base-100 p-4 shadow-sm"
    >
      <h2 className="font-bold flex items-center gap-2">
        <Network className="size-5 text-primary" />
        تحقیق و ساخت نقشه
      </h2>
      <p className="text-sm leading-7">
        موضوع را بنویسید یا خالی بگذارید تا از روی سایت انتخاب شود. صفحات، کلمات
        ذخیره‌شده، برنامه‌ها، سرچ کنسول، رقبا و منابع وب با هم بررسی می‌شوند.
      </p>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!blocked && !run.isPending) run.mutate();
        }}
      >
        <input
          className="input w-full min-w-0 flex-1"
          aria-label="موضوع پیلار"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          maxLength={100}
          disabled={run.isPending}
          placeholder="انتخاب خودکار موضوع از سایت"
        />
        <button
          className="btn btn-primary"
          disabled={blocked || run.isPending || keyword.trim().length === 1}
        >
          {run.isPending
            ? "در حال تحقیق…"
            : draft
              ? "ساخت دوبارهٔ پیش‌نویس"
              : "تحقیق و ساخت پیلار و کلاستر"}
        </button>
      </form>
      <p className="text-xs leading-6 text-base-content/70">
        تحقیق و تحلیل اعتبار مصرف می‌کند.{" "}
        {draft ? "اجرای دوباره جایگزین این پیش‌نویس می‌شود. " : ""}تا تأیید شما
        نقشه تغییر نمی‌کند.
      </p>
      {run.isPending && (
        <div role="status" className="bg-primary/5 rounded-xl p-3 text-sm">
          <span className="loading loading-spinner loading-sm ms-1" /> {stage}
        </div>
      )}
      {run.error && (
        <p role="alert">
          {getStandardErrorMessage(
            run.error,
            "تحقیق کامل نشد. موضوع و اتصال منابع را بررسی کنید.",
          )}
        </p>
      )}
      {draft && (
        <div hidden={run.isPending}>
          <BlueprintEditor
            key={draft.revision}
            result={draft}
            map={map}
            blocked={blocked}
            stale={JSON.stringify(clusters) !== base}
            close={() => setDraft(undefined)}
          />
        </div>
      )}
    </section>
  );
}
