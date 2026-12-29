import { createElement, Children, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type * as React from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { ConfirmDeleteModal } from "@/client/components/ConfirmDeleteModal";
import { ClusterWorkspace } from "./ClusterWorkspace";
import { ContentClusterMap } from "./ContentClusterMap";
import type { ContentCluster } from "@/shared/contentClusters";

const mocks = vi.hoisted(() => ({
  states: [] as unknown[],
  setters: Array.from({ length: 9 }, () => vi.fn()),
  index: 0,
  data: {
    domain: "example.com" as string | null,
    clusters: [] as ContentCluster[],
    pages: [] as { url: string; title: string }[],
    canManage: true,
  },
  pending: null as ContentCluster | null,
  mutate:
    vi.fn<
      (
        cluster: ContentCluster | ContentCluster[],
        options?: { onSettled: () => void },
      ) => void
    >(),
  setQueryData: vi.fn(),
  invalidateQueries: vi.fn(),
  save: vi.fn(),
  discover: vi.fn(),
  alternatives: [] as { url: string; title: string }[],
  discoveryOptions: null as null | {
    queryFn: () => Promise<unknown>;
    enabled: boolean;
  },
  options: null as null | {
    mutationFn: (clusters: ContentCluster[]) => Promise<unknown>;
    onSuccess: (result: { clusters: ContentCluster[] }) => void;
  },
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof React>()),
  useState: () => {
    const index = mocks.index++;
    return [mocks.states[index], mocks.setters[index]];
  },
  useRef: () => ({ current: null }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    setQueryData: mocks.setQueryData,
    invalidateQueries: mocks.invalidateQueries,
  }),
  useQuery: (options: {
    queryKey: string[];
    queryFn: () => Promise<unknown>;
    enabled: boolean;
  }) => {
    if (options.queryKey[0] === "clusterReplacementPages") {
      mocks.discoveryOptions = options;
      return { data: mocks.alternatives };
    }
    return { data: mocks.data };
  },
  useMutation: (options: typeof mocks.options) => {
    mocks.options = options;
    return {
      mutate: mocks.mutate,
      isPending: !!mocks.pending,
      variables: mocks.pending,
    };
  },
}));
vi.mock("./ClusterBuilder", () => ({ ClusterBuilder: () => null }));
vi.mock("./PillarResearch", () => ({ PillarResearch: () => null }));
vi.mock("./PillarAdvisor", () => ({ PillarSearch: () => null }));
vi.mock("./KeywordArchitecture", () => ({ KeywordArchitecture: () => null }));
vi.mock("@/serverFunctions/keywordPlans", () => ({
  getKeywordPlans: vi.fn(),
  removeKeywordPlan: vi.fn(),
}));
vi.mock("@/serverFunctions/keywords", () => ({ getSerpAnalysis: vi.fn() }));
vi.mock("@/serverFunctions/contentClusters", () => ({
  getContentClusters: vi.fn(),
  saveContentClusters: mocks.save,
  discoverClusterPages: mocks.discover,
}));
vi.mock("./ClusterPageDiscovery", () => ({ ClusterPageDiscovery: () => null }));

const cluster = {
  pillar: { url: "https://example.com/hub", title: "Hub" },
  pages: [{ url: "https://example.com/page", title: "Page" }],
};
beforeEach(() => {
  mocks.index = 0;
  mocks.pending = null;
  mocks.alternatives = [];
  mocks.data = {
    domain: "example.com",
    clusters: [],
    pages: [],
    canManage: true,
  };
  mocks.states = [
    [cluster.pillar, ...cluster.pages],
    cluster.pillar.url,
    null,
    [cluster.pages[0].url],
    null,
    "",
    undefined,
    null,
    false,
  ];
});

it("loads unfiltered site pages and saves a replacement outside the suggested group", async () => {
  const replacement = {
    url: "https://example.com/another-topic",
    title: "Different topic",
  };
  mocks.alternatives = [replacement];
  mocks.states[3] = [replacement.url];
  const button = findSave(ContentClusterMap({ projectId: "project-a" }));
  expect(mocks.discoveryOptions!.enabled).toBe(true);
  await mocks.discoveryOptions!.queryFn();
  expect(mocks.discover).toHaveBeenCalledWith({
    data: { projectId: "project-a", source: "sitemap", search: "" },
  });
  button!.onClick();
  expect(mocks.mutate).toHaveBeenCalledWith([
    { pillar: cluster.pillar, pages: [replacement] },
  ]);
});

function findSave(
  node: ReactNode,
  label = "ذخیرهٔ گروه در نقشه",
): { onClick: () => void; disabled: boolean } | undefined {
  if (
    !isValidElement<{
      children?: ReactNode;
      onClick: () => void;
      disabled: boolean;
    }>(node)
  )
    return;
  if (node.type === "button" && node.props.children === label)
    return node.props;
  for (const child of Children.toArray(node.props.children)) {
    const found = findSave(child, label);
    if (found) return found;
  }
}

it("saves the edited group immediately and retains the draft until success", async () => {
  const button = findSave(ContentClusterMap({ projectId: "project-a" }));
  expect(button?.disabled).toBe(false);
  button!.onClick();
  expect(mocks.setters[4]).toHaveBeenCalledWith([cluster]);
  expect(mocks.mutate).toHaveBeenCalledWith([cluster]);
  expect(mocks.setters[1]).not.toHaveBeenCalled();
  mocks.save.mockResolvedValueOnce({ status: "saved", clusters: [cluster] });
  await mocks.options!.mutationFn([cluster]);
  expect(mocks.save).toHaveBeenCalledWith({
    data: { projectId: "project-a", clusters: [cluster], expected: [] },
  });
  mocks.options!.onSuccess({ clusters: [cluster] });
  expect(mocks.invalidateQueries).toHaveBeenCalledWith({
    queryKey: ["clusterGoogleIdeas", "project-a"],
  });
  expect(mocks.setQueryData).toHaveBeenCalledWith(
    ["contentClusters", "project-a"],
    { domain: "example.com", canManage: true, clusters: [cluster], pages: [] },
  );
  expect(mocks.setters[4]).toHaveBeenLastCalledWith(null);
  expect(mocks.setters[1]).toHaveBeenCalledWith("");
});

it("blocks a twenty-first group but allows replacing a group in a full map", () => {
  mocks.data.clusters = Array.from({ length: 20 }, (_, index) => ({
    ...cluster,
    pillar: { ...cluster.pillar, url: `https://example.com/hub-${index}` },
  }));
  const button = findSave(ContentClusterMap({ projectId: "project-a" }));
  expect(button?.disabled).toBe(false);
  button!.onClick();
  expect(mocks.mutate).not.toHaveBeenCalled();
  expect(mocks.setters[5]).toHaveBeenCalledWith(
    expect.stringContaining("۲۰ گروه"),
  );
  mocks.index = 0;
  mocks.states[2] = "https://example.com/hub-0";
  findSave(ContentClusterMap({ projectId: "project-a" }))!.onClick();
  expect(mocks.mutate).toHaveBeenCalledWith(expect.arrayContaining([cluster]));
});

it("saves an existing pillar before support pages are chosen", () => {
  mocks.states[3] = [];
  findSave(ContentClusterMap({ projectId: "project-a" }))!.onClick();
  expect(mocks.mutate).toHaveBeenCalledWith([
    { pillar: cluster.pillar, pages: [] },
  ]);
});
it.each([[1, "", "پیلار"]])(
  "explains incomplete selection instead of silently disabling save",
  (index, value, message) => {
    mocks.states[index] = value;
    const button = findSave(ContentClusterMap({ projectId: "project-a" }));
    expect(button?.disabled).toBe(false);
    button!.onClick();
    expect(mocks.mutate).not.toHaveBeenCalled();
    expect(mocks.setters[5]).toHaveBeenCalledWith(
      expect.stringContaining(message),
    );
  },
);

it("restores the manual picker from persisted pages after reopening", () => {
  mocks.states[0] = [];
  mocks.data.pages = [cluster.pillar, ...cluster.pages];
  findSave(ContentClusterMap({ projectId: "project-a" }))!.onClick();
  expect(mocks.mutate).toHaveBeenCalledWith([cluster]);
});

it("does not fetch replacement pages or offer saving before domain setup", () => {
  mocks.data.domain = null;
  const tree = ContentClusterMap({
    projectId: "unconfigured",
  });
  expect(mocks.discoveryOptions!.enabled).toBe(false);
  expect(findSave(tree)).toBeUndefined();
});
it("does not silently replace another pillar during an edit", () => {
  mocks.data.clusters = [
    cluster,
    {
      ...cluster,
      pillar: { ...cluster.pillar, url: "https://example.com/other" },
    },
  ];
  mocks.states[2] = "https://example.com/other";
  findSave(ContentClusterMap({ projectId: "project-a" }))!.onClick();
  expect(mocks.mutate).not.toHaveBeenCalled();
  expect(mocks.setters[5]).toHaveBeenCalledWith(
    expect.stringContaining("قبلاً گروه دارد"),
  );
});
it("keeps saving disabled for viewers", () => {
  mocks.data.canManage = false;
  expect(
    findSave(ContentClusterMap({ projectId: "project-a" }))?.disabled,
  ).toBe(true);
});

it("lets users undo pending map changes without writing to the server", () => {
  mocks.states[4] = [];
  findSave(
    ContentClusterMap({ projectId: "project-a" }),
    "برگرداندن نقشهٔ ذخیره‌شده",
  )!.onClick();
  expect(mocks.setters[4]).toHaveBeenCalledWith(null);
  expect(mocks.mutate).not.toHaveBeenCalled();
});

it("cancels manual editing without discarding pending map changes", () => {
  findSave(
    ContentClusterMap({ projectId: "project-a" }),
    "انصراف از ویرایش",
  )!.onClick();
  expect(mocks.setters[1]).toHaveBeenCalledWith("");
  expect(mocks.setters[2]).toHaveBeenCalledWith(null);
  expect(mocks.setters[3]).toHaveBeenCalledWith([]);
  expect(mocks.setters[4]).not.toHaveBeenCalled();
  expect(mocks.mutate).not.toHaveBeenCalled();
});

it("uses one save action for the combined draft", () => {
  const tree = ContentClusterMap({ projectId: "project-a" });
  expect(findSave(tree, "ذخیرهٔ نقشه")).toBeUndefined();
  const button = findSave(tree);
  expect(button?.disabled).toBe(false);
  button!.onClick();
  expect(mocks.mutate).toHaveBeenCalledWith([cluster]);
});

function findRemove(node: ReactNode): ((url: string) => void) | undefined {
  if (
    !isValidElement<{ children?: ReactNode; onRemove: (url: string) => void }>(
      node,
    )
  )
    return;
  if (node.type === ClusterWorkspace) return node.props.onRemove;
  for (const child of Children.toArray(node.props.children)) {
    const remove = findRemove(child);
    if (remove) return remove;
  }
}
function deletionDialog(projectId = "project-a") {
  mocks.index = 0;
  const tree: React.ReactElement<{ children: ReactNode }> = ContentClusterMap({
    projectId,
  });
  return Children.toArray(tree.props.children).find(
    (
      child,
    ): child is React.ReactElement<
      React.ComponentProps<typeof ConfirmDeleteModal>
    > => isValidElement(child) && child.type === ConfirmDeleteModal,
  )?.props;
}

it("asks in the app and deletes only the saved group after explicit confirmation", () => {
  mocks.mutate.mockClear();
  mocks.setters[4].mockClear();
  mocks.states = [[], "", null, [], null, "", false, null];
  mocks.setters[7].mockImplementation((value) => {
    mocks.states[7] = value;
  });
  mocks.data.clusters = [cluster];
  mocks.data.pages = [{ ...cluster.pillar, title: "عنوان تازه" }];
  const remove = findRemove(ContentClusterMap({ projectId: "project-a" }))!;
  remove(cluster.pillar.url);
  const dialog = deletionDialog()!;
  expect(dialog.title).toContain("Hub");
  expect(dialog.detail).toContain("۱ صفحهٔ پشتیبان");
  dialog.onClose();
  expect(deletionDialog()).toBeUndefined();
  expect(mocks.mutate).not.toHaveBeenCalled();
  remove(cluster.pillar.url);
  deletionDialog()!.onConfirm();
  expect(mocks.mutate).toHaveBeenCalledTimes(1);
  const [submitted, callbacks] = mocks.mutate.mock.calls[0];
  expect(submitted).toEqual(cluster);
  expect(callbacks?.onSettled).toBeTypeOf("function");
  mocks.pending = cluster;
  const busy = deletionDialog()!;
  expect(busy.title).toContain("در حال حذف");
  const markup = renderToStaticMarkup(createElement(ConfirmDeleteModal, busy));
  expect(markup).toContain('role="status"');
  expect(markup).toContain("activity-chart");
  expect(markup.match(/disabled=""/g)).toHaveLength(2);
  busy.onConfirm();
  expect(mocks.mutate).toHaveBeenCalledTimes(1);
  mocks.pending = null;
  callbacks!.onSettled();
  expect(deletionDialog()).toBeUndefined();
  expect(mocks.setters[4]).not.toHaveBeenCalled();
});

it("drops a deletion prompt on a different project, a changed group or lost access", () => {
  mocks.states = [
    [],
    "",
    null,
    [],
    null,
    "",
    false,
    { projectId: "project-a", group: cluster },
  ];
  mocks.data.clusters = [cluster];
  expect(deletionDialog("project-b")).toBeUndefined();
  expect(deletionDialog()?.title).toContain("Hub");
  mocks.data.canManage = false;
  expect(deletionDialog()).toBeUndefined();
  mocks.data.canManage = true;
  mocks.data.clusters = [{ ...cluster, pages: [] }];
  expect(deletionDialog()).toBeUndefined();
});
