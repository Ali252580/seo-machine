import { pageTypeLabel, pageTypeOf, isArchive } from "@/shared/clusterPageType";
import { relevantSupport, verifiedInventory } from "@/shared/clusterEvidence";
import { useMemo, useState } from "react";
import {
  suggestContentClusters,
  matchesClusterPage,
  clusterLinkUrlKey,
  isEditorialPage,
  type ContentCluster,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";

export function ClusterSuggestions({
  pages,
  clusters,
  disabled,
  onChoose,
}: {
  pages: DiscoveredClusterPage[];
  clusters: ContentCluster[];
  disabled: boolean;
  onChoose: (cluster: ContentCluster) => void;
}) {
  const [search, setSearch] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const available = useMemo(() => {
    const used = new Set(
      clusters.flatMap((cluster) => [
        clusterLinkUrlKey(cluster.pillar.url),
        ...cluster.pages.map((page) => clusterLinkUrlKey(page.url)),
      ]),
    );
    return pages.filter((page) => {
      const key = clusterLinkUrlKey(page.url);
      if (!key || used.has(key) || !isEditorialPage(page.url)) return false;
      used.add(key);
      return true;
    });
  }, [pages, clusters]);
  const filtered = useMemo(
    () => available.filter((page) => matchesClusterPage(page, search)),
    [available, search],
  );
  // Pairwise topic scoring is expensive on large crawl imports. Search the
  // entire inventory first and make the size of the review batch visible.
  const large = available.length > 200;
  const batch = large ? filtered : available;
  const batchSize = 200;
  const last = Math.max(0, Math.ceil(batch.length / batchSize) - 1);
  const index = Math.min(pageIndex, last);
  const offset = index * batchSize;
  const suggestions = useMemo(
    () =>
      suggestContentClusters(
        verifiedInventory(batch.slice(offset, offset + batchSize)),
      )
        .map((group) => ({
          ...group,
          pages: group.pages.filter((p) => relevantSupport(group.pillar, p)),
        }))
        .filter((group) => group.pages.length > 0),
    [batch, offset],
  ).filter((cluster) =>
    [cluster.pillar, ...cluster.pages].some((page) =>
      matchesClusterPage(page, search),
    ),
  );
  const categories = pages.filter((page) => isArchive(pageTypeOf(page)));
  const navigation = pages.filter((page) => page.kind === "navigation");
  return (
    <section className="space-y-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
      <h2 className="text-lg font-bold">پیشنهادهای گروه‌بندی</h2>
      <p className="text-sm leading-7">
        پیلار صفحهٔ مرجع یک موضوع است. برای هر صفحهٔ پشتیبان، دلیل ارتباط را
        ببینید و پیش از ذخیره گروه را بازبینی کنید.
      </p>
      <details className="rounded-lg border border-base-300 bg-base-100 p-4">
        <summary className="cursor-pointer font-semibold">
          دسته‌بندی‌ها و منوی سایت · {categories.length.toLocaleString("fa-IR")}{" "}
          دسته · {navigation.length.toLocaleString("fa-IR")} صفحهٔ منو
        </summary>
        {!categories.length && (
          <p className="text-sm">
            هنوز دسته‌ای شناسایی نشده است. ممکن است سایت دسترسی عمومی را بسته
            باشد یا دسته‌ها در منابع خوانده‌شده نباشند؛ این به معنی نداشتن
            دسته‌بندی نیست.
          </p>
        )}
        <ul className="mt-3 max-h-64 space-y-3 overflow-y-auto">
          {categories.map((page) => (
            <li key={page.url}>
              <a
                className="link"
                href={page.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {page.title}
              </a>
              <span className="ms-2 text-xs">
                {page.categoryLevel === "root"
                  ? "دستهٔ اصلی"
                  : page.parentUrl || page.categoryLevel === "child"
                    ? "زیر‌دسته"
                    : "دسته؛ سطح والد ممکن است مشخص نباشد"}{" "}
                ·{" "}
                {
                  pages.filter((item) => item.categoryUrls?.includes(page.url))
                    .length
                }{" "}
                مقالهٔ مرتبط شناسایی‌شده
              </span>
            </li>
          ))}
        </ul>
        {navigation.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer">
              صفحات منوی سایت · {navigation.length} (دسته‌بندی تأییدشده نیستند)
            </summary>
            <ul>
              {navigation.map((page) => (
                <li key={page.url} className="break-words">
                  <a
                    className="link"
                    href={page.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {page.title}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
      </details>
      <label className="block space-y-2">
        <span>جست‌وجوی گروه با عنوان مقاله یا صفحه</span>
        <input
          className="input input-bordered w-full"
          placeholder="عنوان، نشانی یا عبارت سرچ کنسول"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPageIndex(0);
          }}
        />
      </label>
      <p className="text-sm">
        {suggestions.length.toLocaleString("fa-IR")} گروه پیشنهادی ·{" "}
        {pages
          .filter((page) => pageTypeOf(page) === "article")
          .length.toLocaleString("fa-IR")}{" "}
        مقالهٔ شناسایی‌شده. برای دیدن مقصدهای لینک، هر گروه را باز کنید.
      </p>
      {last > 0 && (
        <div className="flex items-center justify-between flex-wrap gap-2 text-sm">
          <button
            type="button"
            className="btn btn-sm"
            disabled={!index}
            onClick={() => setPageIndex(index - 1)}
          >
            قبلی
          </button>
          <span role="status">
            بررسی صفحه‌های {(offset + 1).toLocaleString("fa-IR")} تا{" "}
            {Math.min(offset + batchSize, batch.length).toLocaleString("fa-IR")}{" "}
            از {batch.length.toLocaleString("fa-IR")}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={index >= last}
            onClick={() => setPageIndex(index + 1)}
          >
            بعدی
          </button>
        </div>
      )}
      <details
        className="rounded-lg border border-base-300 bg-base-100 p-3"
        open={!suggestions.length && filtered.length > 0}
      >
        <summary className="cursor-pointer">
          صفحه‌های بدون گروه · {filtered.length.toLocaleString("fa-IR")} از{" "}
          {available.length.toLocaleString("fa-IR")}
        </summary>
        <ul className="max-h-64 overflow-auto divide-y divide-base-200">
          {filtered.slice(offset, offset + batchSize).map((page) => (
            <li key={page.url} className="flex items-center gap-2 py-2 text-sm">
              <a
                href={page.url}
                dir="auto"
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 flex-1 truncate link link-primary"
                title={page.title}
              >
                {page.title}
              </a>
              <span className="text-xs">{pageTypeLabel(page)}</span>
              {!disabled && (
                <button
                  type="button"
                  className="btn btn-xs btn-outline"
                  onClick={() => onChoose({ pillar: page, pages: [] })}
                >
                  انتخاب به‌عنوان پیلار
                </button>
              )}
            </li>
          ))}
        </ul>
      </details>
      {!pages.length ? (
        <p>ابتدا در مرحلهٔ ۱ صفحات سایت را دریافت کنید.</p>
      ) : !available.length ? (
        <p>همهٔ صفحه‌های قابل گروه‌بندی در نقشه هستند.</p>
      ) : !filtered.length ? (
        <p role="status">صفحه‌ای با این جست‌وجو پیدا نشد.</p>
      ) : !suggestions.length ? (
        <p>
          گروه تازه‌ای با شواهد موضوعی پیدا نشد. از بخش «ساخت یا اصلاح دستی
          گروه» استفاده کنید یا صفحات بیشتری دریافت کنید.
        </p>
      ) : (
        suggestions.map((cluster) => (
          <details
            key={cluster.pillar.url}
            className="space-y-2 rounded-lg border border-base-300 bg-base-100 p-4"
          >
            <summary className="cursor-pointer break-words font-semibold">
              {cluster.pillar.title} · {pageTypeLabel(cluster.pillar)}
              <span className="ms-2 text-sm font-normal text-base-content/60">
                {cluster.pages.length.toLocaleString("fa-IR")} مقصد پیشنهادی
                لینک
              </span>
            </summary>
            <p className="text-sm">
              {cluster.pages.length.toLocaleString("fa-IR")} زیرموضوع ·{" "}
              {categories.some((page) => page.url === cluster.pillar.url)
                ? "این دسته نامزد پیلار است. دلیل پیشنهاد هر صفحه در فهرست آمده است."
                : "پیش از ذخیره، دلیل پیشنهاد هر صفحه و هدف جست‌وجوی آن را بررسی کنید."}
            </p>
            <ul className="max-h-72 space-y-2 overflow-y-auto text-sm">
              {cluster.pages.map((page) => (
                <li key={page.url} className="break-words">
                  <a
                    className="link"
                    href={page.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {page.title}
                  </a>
                  <span className="ms-2 text-xs text-base-content/60">
                    {pageTypeLabel(page)} · تأیید ارتباط در متن یا عبارت‌های
                    مشترک سرچ کنسول
                  </span>
                </li>
              ))}
            </ul>
            <button
              className="btn btn-primary btn-sm"
              disabled={disabled}
              onClick={() => onChoose(cluster)}
            >
              بررسی و اصلاح این گروه
            </button>
          </details>
        ))
      )}
      <p className="text-xs text-base-content/60">
        {available.length.toLocaleString("fa-IR")} صفحه خارج از گروه‌های فعلی.
        گروه‌های پیشنهادی فقط از صفحات دارای متن بررسی‌شده ساخته می‌شوند.
      </p>
    </section>
  );
}
