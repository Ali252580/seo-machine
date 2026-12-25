import type { useClusterMap } from "./useClusterMap";
import { ClusterPageDiscovery } from "./ClusterPageDiscovery";
import { ClusterPagePicker } from "./ClusterPagePicker";
import { ClusterSuggestions } from "./ClusterSuggestions";
import { ClusterGroupImport } from "./ClusterGroupImport";
import { KeywordPlans } from "./KeywordPlans";
import { ClusterSerpReview } from "./ClusterSerpReview";
import { combineTopics } from "./clusterSelection";
import type { ContentCluster } from "@/shared/contentClusters";
import type { Tool } from "./ClusterBuilder";
type MapState = ReturnType<typeof useClusterMap>;
export function ClusterInputs({
  map,
  tool,
  done,
}: {
  map: MapState;
  tool: Tool;
  done: () => void;
}) {
  const {
    projectId,
    query,
    pages,
    clusters,
    pillar,
    pillarUrl,
    selected,
    remember,
    integrate,
    select,
    info,
  } = map;
  const domain = query.data?.domain ?? "";
  const apply = (item: ContentCluster) => {
    if (
      integrate(
        pillar
          ? { ...item, pillar, pages: [item.pillar, ...item.pages] }
          : item,
      )
    )
      done();
  };
  switch (tool) {
    case "pages":
      return (
        <>
          {map.alternatives.isFetching && (
            <p role="status">در حال دریافت صفحات دیگر سایت…</p>
          )}
          {map.alternatives.error && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void map.alternatives.refetch()}
            >
              دریافت دوبارهٔ صفحات سایت
            </button>
          )}
          {pages.length ? (
            <ClusterPagePicker
              pages={pages}
              pillarUrl={pillarUrl}
              selected={selected}
              setSelected={select}
              setPillarUrl={(url) => {
                const page = pages.find((p) => p.url === url);
                if (page) integrate({ pillar: page, pages: [] });
                else map.clearPillar();
              }}
            />
          ) : (
            <p>
              از «ورود صفحات و فایل» صفحه‌ها را دریافت کنید یا تحقیق را شروع
              کنید.
            </p>
          )}
        </>
      );
    case "sources":
      return (
        <>
          {pillar && (
            <p>
              پیلار فعلی حفظ می‌شود و صفحه‌های فایل به پشتیبان‌های آن اضافه
              می‌شوند.
            </p>
          )}
          <ClusterGroupImport
            domain={domain}
            clusters={clusters}
            disabled={map.cannotEdit}
            onSave={apply}
          />
          <ClusterPageDiscovery
            projectId={projectId}
            onPages={remember}
            actions={{
              locked: map.cannotEdit,
              pillar,
              pillarUrl,
              selected,
              onPillar: (page) => integrate({ pillar: page, pages: [] }),
              onMember: (url) => select([...new Set([...selected, url])]),
            }}
          />
        </>
      );
    case "plans":
      return (
        <KeywordPlans
          compact
          projectId={projectId}
          inventory={pages}
          domain={domain}
          clusters={clusters}
          onMap={(item, inspected) => {
            remember(inspected);
            apply(item);
          }}
          onUsePlan={(topic, terms) => {
            const ideas = combineTopics(
              info.ideas,
              terms.filter((t) => t.trim().length >= 2 && t.length <= 100),
            );
            if (ideas.length > 20) {
              map.setValidationError(
                "ابتدا فهرست موضوع‌ها را به کمتر از ۲۰ مورد برسانید.",
              );
              return;
            }
            map.update({
              topic: topic.slice(0, 100),
              ideas,
              result: undefined,
            });
            done();
          }}
        />
      );
    case "suggestions":
      return pages.length ? (
        <ClusterSuggestions
          pages={pages}
          clusters={clusters}
          disabled={map.cannotEdit}
          onChoose={apply}
        />
      ) : (
        <p>ابتدا صفحات سایت را دریافت کنید.</p>
      );
    case "compare":
      return pillar ? (
        <ClusterSerpReview
          key={pillar.url}
          projectId={projectId}
          pillar={pillar}
          pages={pages}
          selected={selected}
          onAdd={(url) => select([...selected, url])}
        />
      ) : (
        <p>ابتدا یک پیلار انتخاب کنید.</p>
      );
  }
}
