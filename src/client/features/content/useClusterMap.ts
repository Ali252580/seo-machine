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
import { useClusterChanges } from "./useClusterChanges";
export function useClusterMap(projectId: string) {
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
  const [validationError, setValidationError] = useState("");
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
  const { data: alternativePages = [] } = alternatives;
  const pages = mergeDiscoveredPages([
    ...(query.data?.pages ?? []),
    ...alternativePages,
    ...(query.data?.clusters ?? []).flatMap((cluster) => [
      cluster.pillar,
      ...cluster.pages,
    ]),
    ...incomingPages,
  ]);
  const evidenceByUrl = new Map(pages.map((page) => [page.url, page]));
  const withEvidence = (page: ContentCluster["pillar"]) => ({
    ...evidenceByUrl.get(page.url),
    ...page,
  });
  const researchTopic = useRef<((term: string) => void) | null>(null);
  const editor = useRef<HTMLDetailsElement>(null);
  const discovery = useRef<HTMLDetailsElement>(null);
  const closeEditor = () => {
    if (!draft) clear();
    setEditingUrl(null);
    setPillarUrl("");
    setSelected([]);
    setValidationError("");
    if (editor.current) editor.current.open = false;
  };
  const editCluster = (cluster: ContentCluster) => {
    begin();
    setValidationError("");
    setEditingUrl(cluster.pillar.url);
    setPages((current) =>
      mergeDiscoveredPages([...current, cluster.pillar, ...cluster.pages]),
    );
    setPillarUrl(cluster.pillar.url);
    setSelected(cluster.pages.map((page) => page.url));
    if (editor.current) {
      editor.current.open = true;
      editor.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };
  const clusters = draft ?? query.data?.clusters ?? [];
  const { save, remove, begin, clear } = useClusterChanges(
    projectId,
    query.data,
    () => {
      setDraft(null);
      closeEditor();
    },
    (url) => {
      setPages((current) => current.filter((page) => page.url !== url));
      if (editingUrl === url || pillarUrl === url) closeEditor();
    },
  );
  const busy = save.isPending || remove.isPending;
  const pillar = pages.find((page) => page.url === pillarUrl);
  const otherClusters = clusters.filter(
    (cluster) => cluster.pillar.url !== editingUrl,
  );
  const missingDomain = query.data?.domain === null;
  const duplicatePillar = Boolean(
    pillarUrl &&
    otherClusters.some(
      (group) =>
        clusterLinkUrlKey(group.pillar.url) === clusterLinkUrlKey(pillarUrl),
    ),
  );
  const saveGroup = () => {
    if (missingDomain || !query.data?.canManage || busy) return;
    if (duplicatePillar) {
      setValidationError(
        "این پیلار قبلاً گروه دارد. برای حفظ صفحه‌های قبلی، «اصلاح گروه» را در همان گروه بزنید.",
      );
      return;
    }
    const chosen = pages.filter(
      (page) => page.url !== pillarUrl && selected.includes(page.url),
    );
    const identities = [pillarUrl, ...chosen.map((page) => page.url)].map(
      (url) => clusterLinkUrlKey(url),
    );
    if (pillar && new Set(identities).size !== identities.length) {
      setValidationError(
        "یک صفحه با دو شکل متفاوت از نشانی انتخاب شده است. مورد تکراری را بردارید.",
      );
      return;
    }
    const message = !pillar
      ? "ابتدا صفحهٔ پیلار را انتخاب کنید."
      : !chosen.length &&
          clusters.some(
            (g) => g.pillar.url === editingUrl && g.pages.length > 0,
          )
        ? "برای حفظ گروه موجود حداقل یک صفحهٔ پشتیبان را نگه دارید."
        : chosen.length > 20
          ? "برای هر پیلار حداکثر ۲۰ صفحه انتخاب کنید."
          : otherClusters.length >= 20
            ? "نقشه حداکثر ۲۰ گروه دارد؛ یک گروه موجود را اصلاح یا حذف کنید."
            : "";
    setValidationError(message);
    if (message || !pillar) return;
    const previous = clusters.find((g) => g.pillar.url === editingUrl);
    const next = [
      ...otherClusters,
      {
        ...previous,
        pillar: {
          ...pillar,
          ...(previous?.pillar.pillarTopics
            ? { pillarTopics: previous.pillar.pillarTopics }
            : {}),
        },
        pages: chosen,
      },
    ];
    begin();
    setDraft(next);
    setEditingUrl(pillar.url);
    save.mutate(next);
  };
  const cannotEdit = missingDomain || !query.data?.canManage || busy;
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const suggestionsRef = useRef<HTMLDetailsElement>(null);
  const error = query.error || save.error || remove.error;
  return {
    projectId,
    query,
    pages,
    clusters,
    draft,
    pillarUrl,
    selected,
    setPages,
    editCluster,
    cannotEdit,
    missingDomain,
    begin,
    setDraft,
    save,
    discovery,
    researchTopic,
    suggestionsRef,
    editor,
    error,
    remove,
    clear,
    closeEditor,
    busy,
    saveGroup,
    withEvidence,
    editingUrl,
    setEditingUrl,
    pillar,
    setPillarUrl,
    setSelected,
    setValidationError,
    setSuggestionsOpen,
    suggestionsOpen,
    validationError,
    alternatives,
    duplicatePillar,
    otherClusters,
  };
}
