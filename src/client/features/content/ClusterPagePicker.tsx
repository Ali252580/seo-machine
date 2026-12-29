import { relevantSupport, verifiedInventory } from "@/shared/clusterEvidence";
import {
  pageTypeLabel,
  pageTypeOf,
  typeLabels,
} from "@/shared/clusterPageType";
import { PageEvidence } from "./DiscoveryResults";
import { useState } from "react";
import {
  suggestClusterPages,
  matchesClusterPage,
  clusterLinkUrlKey,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";

export function ClusterPagePicker({
  pages,
  pillarUrl,
  selected,
  setPillarUrl,
  setSelected,
}: {
  pages: DiscoveredClusterPage[];
  pillarUrl: string;
  selected: string[];
  setPillarUrl: (url: string) => void;
  setSelected: (urls: string[]) => void;
}) {
  const pillar = pages.find((page) => page.url === pillarUrl);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const types = new Set(pages.map(pageTypeOf));
  const activeType = [...types].find((key) => key === type);
  const suggested = pillar
    ? suggestClusterPages(
        pillar,
        verifiedInventory(pages).filter((p) => relevantSupport(pillar, p)),
      )
    : [];
  const recommended = new Set(suggested.map((page) => page.url));
  const pillarKey = clusterLinkUrlKey(pillarUrl);
  const visiblePages = [
    ...suggested,
    ...pages.filter((page) => !recommended.has(page.url)),
  ].filter(
    (page) =>
      clusterLinkUrlKey(page.url) !== pillarKey &&
      (selected.includes(page.url) ||
        clusterLinkUrlKey(page.canonicalUrl ?? page.url) !==
          clusterLinkUrlKey(pillar?.canonicalUrl ?? pillarUrl)) &&
      (!activeType || pageTypeOf(page) === activeType) &&
      matchesClusterPage(page, search),
  );
  return (
    <>
      <label className="block space-y-2">
        <span>صفحهٔ پیلار (مرجع اصلی)</span>
        <select
          className="select select-bordered w-full"
          value={pillarUrl}
          onChange={(event) => setPillarUrl(event.target.value)}
        >
          <option value="">انتخاب صفحهٔ مرجع</option>
          {pages.map((page) => (
            <option key={page.url} value={page.url}>
              {page.title} · {pageTypeLabel(page)}
            </option>
          ))}
        </select>
      </label>
      {pillar && <PageEvidence page={pillar} />}
      <button
        className="btn btn-sm btn-outline"
        disabled={!suggested.length}
        onClick={() =>
          pillar &&
          setSelected(
            [...new Set([...selected, ...suggested.map((p) => p.url)])].slice(
              0,
              20,
            ),
          )
        }
      >
        افزودن پیشنهادهای مرتبط
      </button>
      <p className="text-xs text-base-content/60">
        {pillar
          ? suggested.length
            ? `${suggested.length.toLocaleString("fa-IR")} صفحهٔ پیشنهادی در ابتدای فهرست آمده است.`
            : "برای این پیلار صفحهٔ مرتبطی پیدا نشد. می‌توانید دستی انتخاب کنید."
          : "برای دیدن پیشنهادهای مرتبط، ابتدا پیلار را انتخاب کنید."}{" "}
        فقط صفحات دارای متن مرتبط یا عبارت مشترک سرچ کنسول پیشنهاد می‌شوند.
      </p>
      {selected.length > 0 && (
        <section
          aria-label="انتخاب‌های فعلی"
          className="rounded-lg bg-base-200 p-3"
        >
          <p className="mb-2 text-sm font-medium">
            انتخاب‌های فعلی · مستقل از فیلتر جست‌وجو
          </p>
          <ul className="flex flex-wrap gap-2">
            {pages
              .filter((page) => selected.includes(page.url))
              .map((page) => (
                <li key={page.url}>
                  <button
                    type="button"
                    className="btn btn-sm h-auto whitespace-normal text-start"
                    onClick={() =>
                      setSelected(selected.filter((url) => url !== page.url))
                    }
                    aria-label={`حذف ${page.title} از انتخاب‌ها`}
                  >
                    {page.title} ×
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}
      <label className="block space-y-2">
        <span>نوع صفحهٔ پشتیبان</span>
        <select
          className="select select-bordered w-full"
          value={activeType ?? ""}
          onChange={(event) => setType(event.target.value)}
        >
          <option value="">همهٔ انواع</option>
          {[...types].map((key) => (
            <option key={key} value={key}>
              {typeLabels[key]}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-2">
        <span>جست‌وجو در صفحات برای جایگزینی</span>
        <input
          className="input input-bordered w-full"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="عنوان، نشانی یا عبارت سرچ کنسول"
        />
      </label>
      <p className="text-sm">
        جست‌وجو در صفحات شناسایی‌شده، انتخاب‌ها را حفظ می‌کند. سقف نقشهٔ سایت
        ۲۰۰ نشانی است.
      </p>
      {!visiblePages.length && (
        <p role="status">
          صفحه‌ای با این جست‌وجو پیدا نشد. عبارت را تغییر دهید یا در مرحلهٔ اول
          صفحات بیشتری دریافت کنید.
        </p>
      )}
      <fieldset disabled={!pillar} className="max-h-72 space-y-2 overflow-auto">
        <legend className="mb-2 font-medium">
          صفحات کلاستر · {selected.length.toLocaleString("fa-IR")} از ۲۰ انتخاب
          شده
        </legend>
        {visiblePages.map((page) => (
          <label
            key={page.url}
            className="flex items-start gap-3 rounded-lg border border-base-300 p-3"
          >
            <input
              type="checkbox"
              className="checkbox checkbox-sm"
              checked={selected.includes(page.url)}
              disabled={selected.length >= 20 && !selected.includes(page.url)}
              onChange={(event) =>
                setSelected(
                  event.target.checked
                    ? [...selected, page.url]
                    : selected.filter((url) => url !== page.url),
                )
              }
            />
            <span className="min-w-0">
              <span className="block">
                {page.title}{" "}
                {recommended.has(page.url) && (
                  <span className="badge badge-sm badge-outline">پیشنهادی</span>
                )}
              </span>
              <PageEvidence page={page} />
              {recommended.has(page.url) && (
                <span className="text-xs">
                  ارتباط در متن صفحه یا جست‌وجوهای مشترک
                </span>
              )}
              <a
                href={page.url}
                className="link text-xs"
                target="_blank"
                rel="noopener noreferrer"
              >
                مشاهدهٔ صفحه
              </a>
            </span>
          </label>
        ))}
      </fieldset>
    </>
  );
}
