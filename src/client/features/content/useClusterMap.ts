import type { KeywordPlan } from "@/shared/keywordPlan";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getContentClusters,
  discoverClusterPages,
} from "@/serverFunctions/contentClusters";
import {
  mergeDiscoveredPages,
  clusterLinkUrlKey,
  type DiscoveredClusterPage,
  type ContentCluster,
} from "@/shared/contentClusters";
import { identity, type Page } from "@/shared/clusterBlueprint";
import { useClusterChanges } from "./useClusterChanges";
import {
  combinePages,
  combineTopics,
  draftGroup,
  planDraft,
  emptyInfo,
  saveSelection,
  type DraftInfo,
} from "./clusterSelection";
import type { Blueprint } from "./buildBlueprint";

export function useClusterMap(projectId: string, initialPlan?: KeywordPlan) {
  const key = ["contentClusters", projectId];
  const query = useQuery({
    queryKey: key,
    queryFn: () => getContentClusters({ data: { projectId } }),
  });
  const [incomingPages, setPages] = useState<DiscoveredClusterPage[]>([]);
  const [pillarUrl, setPillarUrl] = useState("");
  const [editingUrl, setEditingUrl] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [draft, setDraft] = useState<ContentCluster[] | null>(null);
  const [validationError, setValidationError] = useState(
    (initialPlan?.pages.length ?? 0) > 21
      ? "ظرفیت هر گروه ۲۰ موضوع نگارش است. برنامهٔ کامل در بخش برنامه‌های کلمات باقی می‌ماند."
      : "",
  );
  const [metadata, setInfo] = useState<DraftInfo>(() =>
    initialPlan ? planDraft(initialPlan.pages) : emptyInfo,
  );
  const info = metadata || emptyInfo;
  const builder = useRef<HTMLElement>(null);
  const alternatives = useQuery({
    queryKey: ["clusterReplacementPages", projectId],
    queryFn: () =>
      discoverClusterPages({
        data: { projectId, source: "sitemap", search: "" },
      }),
    enabled: Boolean(
      pillarUrl && query.data?.canManage && query.data.domain !== null,
    ),
    refetchOnWindowFocus: false,
    staleTime: 5 * 60 * 1000,
  });
  const clusters = query.data?.clusters ?? [];
  const pages = mergeDiscoveredPages([
    ...(query.data?.pages ?? []),
    ...(alternatives.data ?? []),
    ...clusters.flatMap((g) => [g.pillar, ...g.pages]),
    ...incomingPages,
  ]).map((p) =>
    info.titles[p.url] === undefined ? p : { ...p, title: info.titles[p.url] },
  );
  const byUrl = new Map(pages.map((page) => [page.url, page]));
  const withEvidence = (page: Page) => ({ ...byUrl.get(page.url), ...page });
  const pillar = byUrl.get(pillarUrl);
  const members = selected.flatMap((url) => {
    const p = byUrl.get(url);
    return p && url !== pillarUrl ? [p] : [];
  });
  const current = clusters.find((g) => g.pillar.url === editingUrl);
  const group = draftGroup(pillar, members, info, current);
  const sources = group
    ? clusters.filter(
        (g) =>
          g !== current &&
          g.pages.some((p) => identity(p) === identity(group.pillar)),
      )
    : [];
  const missingDomain = query.data?.domain === null;
  const closeEditor = () => {
    clear();
    setEditingUrl(null);
    setPillarUrl("");
    setSelected([]);
    setValidationError("");
    setInfo(emptyInfo);
  };
  const { save, remove, begin, clear } = useClusterChanges(
    projectId,
    query.data,
    () => {
      setDraft(null);
      closeEditor();
    },
    (url) => {
      setPages((prev) => prev.filter((page) => page.url !== url));
      if (editingUrl === url || pillarUrl === url) closeEditor();
    },
  );
  const busy = save.isPending || remove.isPending;
  const cannotEdit = missingDomain || !query.data?.canManage || busy;
  const remember = (extra: DiscoveredClusterPage[]) =>
    setPages((prev) => mergeDiscoveredPages([...prev, ...extra]));
  const focus = () =>
    builder.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  const update = (patch: Partial<DraftInfo>) => {
    begin();
    setValidationError("");
    setInfo((prev) => ({ ...prev, ...patch }));
  };
  const clearPillar = () => {
    begin();
    setPillarUrl("");
    setValidationError("");
  };
  const select = (urls: string[]) => {
    if (urls.length > 20) {
      setValidationError("برای هر پیلار حداکثر ۲۰ صفحه انتخاب کنید.");
      return;
    }
    const next = new Set(urls.map((url) => clusterLinkUrlKey(url)));
    const removed = members.filter((p) => !next.has(identity(p))).map(identity);
    update({
      excluded: [
        ...(info.excluded ?? []).filter((id) => !next.has(id)),
        ...removed,
      ],
    });
    setSelected(urls);
  };
  const editCluster = (item: ContentCluster, topic?: string) => {
    begin();
    remember([item.pillar, ...item.pages]);
    setEditingUrl(item.pillar.url);
    setPillarUrl(item.pillar.url);
    setSelected(item.pages.map((p) => p.url));
    setInfo({
      ...emptyInfo,
      topic: topic ?? item.pillar.pillarTopics?.[0] ?? "",
      ideas: item.planned ?? [],
    });
    setValidationError("");
    focus();
  };
  const integrate = (
    item: { pillar?: Page; pages: Page[]; planned?: string[] },
    result?: Blueprint,
  ) => {
    const head = result ? (pillar ?? item.pillar) : (item.pillar ?? pillar);
    const existing = head
      ? clusters.find((g) => identity(g.pillar) === identity(head))
      : undefined;
    if (existing && current && existing !== current) {
      setValidationError(
        "این پیلار گروه دیگری دارد. ابتدا ویرایش فعلی را تمام کنید.",
      );
      return false;
    }
    const initial = existing !== current ? existing : undefined;
    const chosen = combinePages(
      head,
      members,
      [...(initial?.pages ?? []), ...item.pages],
      result ? info.excluded : [],
    );
    const ideas = combineTopics(
      info.ideas,
      [...(initial?.planned ?? []), ...(item.planned ?? [])],
      result ? info.removedIdeas : [],
    );
    if (!result && (chosen.length > 20 || ideas.length > 20)) {
      setValidationError(
        "ظرفیت پیش‌نویس کافی نیست. حداکثر ۲۰ صفحه و ۲۰ موضوع قابل انتخاب است.",
      );
      return false;
    }
    remember([...(result?.list ?? []), ...chosen, ...(head ? [head] : [])]);
    if (existing) setEditingUrl(existing.pillar.url);
    setPillarUrl(head?.url ?? "");
    setSelected(chosen.slice(0, 20).map((p) => p.url));
    update({
      topic: result?.keyword || info.topic || head?.pillarTopics?.[0] || "",
      ideas: ideas.slice(0, 20),
      result: result ?? (head?.url === pillarUrl ? info.result : undefined),
    });
    if (chosen.length > 20 || ideas.length > 20)
      setValidationError(
        "فقط ۲۰ مورد اول در پیش‌نویس جا شد. انتخاب‌های قبلی حفظ شدند.",
      );
    return true;
  };
  const saveGroup = () => {
    if (cannotEdit) return;
    const message = selectionProblem(
      group,
      clusters,
      editingUrl,
      selected.length,
    );
    if (message || !group) {
      setValidationError(message);
      return;
    }
    const next = saveSelection(clusters, group, editingUrl);
    begin();
    setValidationError("");
    setDraft(next);
    save.mutate(next);
  };
  return {
    begin,
    setValidationError,
    projectId,
    query,
    pages,
    clusters,
    draft,
    pillarUrl,
    selected,
    remember,
    editCluster,
    cannotEdit,
    missingDomain,
    setDraft,
    save,
    error: query.error || save.error || remove.error,
    remove,
    clear,
    closeEditor,
    busy,
    saveGroup,
    withEvidence,
    editingUrl,
    pillar,
    validationError,
    alternatives,
    info,
    group,
    sources,
    integrate,
    select,
    update,
    members,
    builder,
    focus,
    clearPillar,
  };
}

function selectionProblem(
  group: ContentCluster | undefined,
  clusters: ContentCluster[],
  editingUrl: string | null,
  count: number,
) {
  if (!group) return "ابتدا صفحهٔ پیلار را انتخاب کنید.";
  const other = clusters.filter((g) => g.pillar.url !== editingUrl);
  if (other.some((g) => identity(g.pillar) === identity(group.pillar)))
    return "این پیلار قبلاً گروه دارد. برای حفظ صفحه‌های قبلی، «اصلاح گروه» را در همان گروه بزنید.";
  const keys = [group.pillar, ...group.pages].map(identity);
  if (new Set(keys).size !== keys.length || group.pages.length !== count)
    return "صفحهٔ تکراری یا ناموجود را از انتخاب‌ها بردارید.";
  if (
    !group.pages.length &&
    clusters.some((g) => g.pillar.url === editingUrl && g.pages.length)
  )
    return "برای حفظ گروه موجود حداقل یک صفحهٔ پشتیبان را نگه دارید.";
  if (group.pages.length > 20)
    return "برای هر پیلار حداکثر ۲۰ صفحه انتخاب کنید.";
  if (other.length >= 20)
    return "نقشه حداکثر ۲۰ گروه دارد؛ یک گروه موجود را اصلاح یا حذف کنید.";
  if ([group.pillar, ...group.pages].some((p) => !p.title.trim()))
    return "عنوان صفحه را بنویسید.";
  if (
    group.planned?.some((t) => t.length < 2 || t.length > 100) ||
    (group.planned?.length ?? 0) > 20
  )
    return "حداکثر ۲۰ موضوع با حداقل دو نویسه وارد کنید.";
  return "";
}
