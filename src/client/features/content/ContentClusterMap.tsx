import { LoadingStatus } from "@/client/components/LoadingStatus";
import { useClusterDeletion } from "./useClusterDeletion";
import { toast } from "sonner";
import { ClusterOverview } from "./ClusterOverview";
import { ClusterSerpReview } from "./ClusterSerpReview";
import { Layers } from "lucide-react";
import {
  type ContentCluster,
  mergeDiscoveredPages,
  clusterLinkUrlKey,
} from "@/shared/contentClusters";
import { mapMessage } from "./useClusterChanges";
import { useClusterMap } from "./useClusterMap";
import { ClusterPageDiscovery } from "./ClusterPageDiscovery";
import { ClusterPagePicker } from "./ClusterPagePicker";
import { ClusterSuggestions } from "./ClusterSuggestions";

import { ClusterWorkspace } from "./ClusterWorkspace";

export function ContentClusterMap({ projectId }: { projectId: string }) {
  const map = useClusterMap(projectId);
  const { dialog, requestDeletion } = useClusterDeletion(map);
  return (
    <main
      dir="rtl"
      className="mx-auto w-full max-w-6xl space-y-4 p-3 pb-24 md:p-7"
    >
      <ClusterOverview {...map} />
      {renderWorkspace(map, requestDeletion)}
      {renderEditor(map)}
      {dialog}
    </main>
  );
}

function renderWorkspace(
  {
    projectId,
    query,
    pages,
    clusters,
    draft,
    pillarUrl,
    selected,
    editCluster,
    cannotEdit,
    missingDomain,
    setDraft,
    save,
    discovery,
    editor,
    clear,
    closeEditor,
    busy,
    saveGroup,
    withEvidence,
    editingUrl,
  }: ReturnType<typeof useClusterMap>,
  requestDeletion: (group: ContentCluster) => void,
) {
  return (
    <>
      {query.data && (!missingDomain || clusters.length > 0) && (
        <>
          <div
            id="cluster-workspace"
            className="scroll-mt-4 flex flex-wrap items-center justify-between gap-3"
          >
            <h2 className="text-lg font-semibold">نقشهٔ موضوعی سایت</h2>
            {query.data.canManage &&
              !missingDomain &&
              (clusters.length > 0 ||
                draft !== null ||
                pillarUrl ||
                selected.length > 0) && (
                <button
                  className="btn btn-primary"
                  disabled={
                    !query.data?.canManage ||
                    (draft === null && !pillarUrl && !selected.length) ||
                    busy ||
                    clusters.length > 20
                  }
                  onClick={() =>
                    pillarUrl || selected.length
                      ? saveGroup()
                      : save.mutate(clusters)
                  }
                >
                  {save.isPending ? (
                    <LoadingStatus>در حال ذخیره…</LoadingStatus>
                  ) : (
                    "ذخیرهٔ نقشه"
                  )}
                </button>
              )}
          </div>
          {save.isSuccess && draft === null && (
            <p role="status" className="text-success">
              نقشه ذخیره شد و در نگارش صفحات سایت استفاده می‌شود.
            </p>
          )}
          {draft !== null && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm"
            >
              <p>
                تغییرات هنوز ذخیره نشده‌اند. برای استفاده از این گروه‌ها در
                نگارش، «ذخیرهٔ نقشه» را بزنید.
              </p>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                disabled={save.isPending}
                onClick={() => {
                  clear();
                  setDraft(null);
                  closeEditor();
                  save.reset?.();
                }}
              >
                برگرداندن نقشهٔ ذخیره‌شده
              </button>
            </div>
          )}
          {query.data && !clusters.length && (
            <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-primary/35 bg-base-200/40 p-7 text-center">
              <Layers className="text-primary" aria-hidden="true" />
              <h3 className="font-bold">هنوز گروهی در نقشه ندارید</h3>
              <p className="text-sm text-base-content/75">
                {pages.length
                  ? "یک صفحهٔ اصلی انتخاب کنید و صفحه‌های مرتبط را به آن وصل کنید."
                  : "برای ساخت اولین گروه، صفحات سایت را دریافت کنید یا فایل صفحات را وارد کنید."}
              </p>
              {query.data.canManage && (
                <a
                  className="btn btn-sm btn-outline"
                  href={pages.length ? "#cluster-editor" : "#cluster-discovery"}
                  onClick={() => {
                    const target = pages.length
                      ? editor.current
                      : discovery.current;
                    if (target) target.open = true;
                  }}
                >
                  {pages.length
                    ? "انتخاب پیلار و صفحه‌ها"
                    : "افزودن اولین صفحات"}
                </a>
              )}
            </div>
          )}
          {clusters.length > 0 && (
            <ClusterWorkspace
              clusters={clusters.map((group) => ({
                pillar: withEvidence(group.pillar),
                pages: group.pages.map(withEvidence),
              }))}
              projectId={projectId}
              disabled={cannotEdit}
              saved={draft === null}
              onEdit={editCluster}
              onRemove={(url) => {
                if (cannotEdit || draft) return;
                if (
                  (editingUrl && editingUrl !== url) ||
                  (!editingUrl && pillarUrl && pillarUrl !== url)
                ) {
                  toast.error("ابتدا ویرایش گروه دیگر را ذخیره یا لغو کنید.");
                  return;
                }
                const group = query.data?.clusters.find(
                  (c) => c.pillar.url === url,
                );
                if (group) requestDeletion(group);
              }}
            />
          )}
        </>
      )}
    </>
  );
}
function renderEditor({
  projectId,
  query,
  pages,
  clusters,
  pillarUrl,
  selected,
  setPages,
  editCluster,
  cannotEdit,
  missingDomain,
  begin,
  save,
  discovery,
  suggestionsRef,
  editor,
  closeEditor,
  saveGroup,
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
}: ReturnType<typeof useClusterMap>) {
  return (
    <>
      {query.data && !missingDomain && (
        <>
          <details
            ref={discovery}
            key={query.data ? "loaded" : "loading"}
            open={
              query.data?.pages.length === 0 &&
              query.data?.clusters.length === 0
            }
            id="cluster-discovery"
            className="scroll-mt-4 space-y-4 rounded-xl border border-base-300 p-4"
          >
            <summary className="cursor-pointer text-base font-semibold">
              افزودن صفحات · دریافت از سایت یا بارگذاری فایل
            </summary>
            <ClusterPageDiscovery
              projectId={projectId}
              actions={{
                locked: cannotEdit,
                pillar,
                pillarUrl,
                selected,
                onPillar: (page) => {
                  begin();
                  const existing = clusters.find(
                    (group) => group.pillar.url === page.url,
                  );
                  setPillarUrl(page.url);
                  setSelected(
                    existing?.pages.map((member) => member.url) ?? [],
                  );
                  setEditingUrl(existing?.pillar.url ?? null);
                  setValidationError("");
                },
                onMember: (url) =>
                  setSelected((current) =>
                    current.length < 20 && !current.includes(url)
                      ? [...current, url]
                      : current,
                  ),
              }}
              onPages={(incoming) =>
                setPages((current) =>
                  mergeDiscoveredPages([...current, ...incoming]),
                )
              }
            />
          </details>
          {pages.length > 0 && (
            <details
              id="cluster-suggestions"
              ref={suggestionsRef}
              onToggle={(event) => setSuggestionsOpen(event.currentTarget.open)}
              className="rounded-xl border border-base-300 p-4"
            >
              <summary className="cursor-pointer font-semibold">
                صفحه‌های بدون گروه و پیشنهاد پیلار
              </summary>
              {suggestionsOpen && (
                <div className="mt-4">
                  <ClusterSuggestions
                    pages={pages}
                    clusters={clusters}
                    disabled={cannotEdit}
                    onChoose={editCluster}
                  />
                </div>
              )}
            </details>
          )}
          <details
            id="cluster-editor"
            ref={editor}
            className="space-y-4 rounded-xl border border-base-300 p-4"
          >
            <summary className="cursor-pointer font-semibold">
              ساخت یا اصلاح دستی گروه
            </summary>
            {query.data && !query.data.canManage && (
              <p role="status">
                برای ذخیرهٔ نقشه به دسترسی مدیر یا مالک پروژه نیاز دارید.
              </p>
            )}
            {(validationError || save.error) && (
              <p role="alert" className="text-error">
                {validationError || mapMessage(save.error)}
              </p>
            )}
            {alternatives.isFetching && (
              <LoadingStatus>در حال دریافت صفحات جایگزین…</LoadingStatus>
            )}
            {alternatives.error && (
              <p role="alert">
                دریافت صفحات دیگر سایت انجام نشد؛ انتخاب‌های فعلی حفظ شده‌اند.
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void alternatives.refetch()}
                >
                  تلاش دوباره
                </button>
              </p>
            )}
            {pages.length > 0 && (
              <fieldset className="space-y-4" disabled={cannotEdit}>
                {pillar && (
                  <ClusterSerpReview
                    key={pillar.url}
                    projectId={projectId}
                    pillar={pillar}
                    pages={pages}
                  />
                )}
                {duplicatePillar && (
                  <p role="status">
                    این صفحه قبلاً پیلار است. برای حفظ زیرموضوع‌ها، گروه قبلی را
                    باز کنید.{" "}
                    <button
                      className="btn btn-sm btn-outline"
                      type="button"
                      onClick={() => {
                        const group = otherClusters.find(
                          (c) =>
                            clusterLinkUrlKey(c.pillar.url) ===
                            clusterLinkUrlKey(pillarUrl),
                        );
                        if (group) editCluster(group);
                      }}
                    >
                      تکمیل گروه موجود
                    </button>
                  </p>
                )}
                <ClusterPagePicker
                  pages={pages}
                  pillarUrl={pillarUrl}
                  selected={selected}
                  setPillarUrl={(url) => {
                    begin();
                    setPillarUrl(url);
                    setValidationError("");
                  }}
                  setSelected={(urls) => {
                    setSelected(urls);
                    setValidationError("");
                  }}
                />
                <button
                  className="btn btn-outline"
                  type="button"
                  disabled={cannotEdit}
                  onClick={saveGroup}
                >
                  {save.isPending ? (
                    <LoadingStatus>در حال ذخیره…</LoadingStatus>
                  ) : (
                    "ذخیرهٔ گروه در نقشه"
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost ms-2"
                  disabled={save.isPending}
                  onClick={closeEditor}
                >
                  انصراف از ویرایش
                </button>
                <p className="text-xs">
                  می‌توانید ابتدا پیلار را به‌تنهایی ثبت کنید و بعد تا ۲۰ صفحهٔ
                  پشتیبان به آن اضافه کنید.
                </p>
              </fieldset>
            )}
            {!pages.length && (
              <p>
                ابتدا صفحات را دریافت کنید یا «اصلاح گروه» را در نقشهٔ ذخیره‌شده
                بزنید.
              </p>
            )}
          </details>
        </>
      )}
    </>
  );
}
