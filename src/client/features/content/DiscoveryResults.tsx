import {
  pageTypeLabel,
  pageTypeOf,
  typeLabels,
} from "@/shared/clusterPageType";
import { sort } from "remeda";
import { useState } from "react";
import {
  clusterReviewReason,
  suggestClusterPages,
  discoveryLabels,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";

import { relevantSupport, verifiedInventory } from "@/shared/clusterEvidence";
const number = (value: number) => value.toLocaleString("fa-IR");

export function PageEvidence({ page }: { page: DiscoveredClusterPage }) {
  return (
    <span className="block space-y-1 text-xs leading-6">
      <span className="flex flex-wrap gap-1">
        <span className="badge badge-sm badge-primary badge-soft">
          {pageTypeLabel(page)}
        </span>
        {page.sources?.length
          ? page.sources.map((source) => (
              <span className="badge badge-sm badge-outline" key={source}>
                {discoveryLabels[source]}
              </span>
            ))
          : "منبع این صفحه در دریافت قبلی ثبت نشده است."}
      </span>
      {page.bodyKind && (
        <span>
          {page.bodyKind === "text"
            ? "متن بررسی شد"
            : page.bodyKind === "visual"
              ? "تصویری، خارج از پیشنهادها"
              : "متن ناکافی، خارج از پیشنهادها"}
        </span>
      )}
      {page.gsc && (
        <span className="block text-base-content/75">
          {page.gsc.terms.length ? (
            <>
              عبارت‌های ثبت‌شده در گوگل ·{" "}
              {page.gsc.terms
                .slice(0, 3)
                .map((term) => "«" + term + "»")
                .join("، ")}
              {page.gsc.terms.length > 3 &&
                ` و ${number(page.gsc.terms.length - 3)} عبارت دیگر`}
            </>
          ) : (
            "عبارت جست‌وجو در این نمونه موجود نیست."
          )}
          {" · "}
          <bdi>{page.gsc.start}</bdi> تا <bdi>{page.gsc.end}</bdi>
        </span>
      )}
    </span>
  );
}

export function sharedQueries(pages: DiscoveredClusterPage[]) {
  const groups = new Map<string, DiscoveredClusterPage[]>();
  for (const page of pages)
    for (const term of new Set(page.gsc?.terms)) {
      const group = groups.get(term) ?? [];
      group.push(page);
      groups.set(term, group);
    }
  return sort(
    [...groups].filter(([, group]) => group.length > 1),
    (a, b) => b[1].length - a[1].length,
  );
}

export interface DiscoveryActions {
  pillarUrl: string;
  pillar?: DiscoveredClusterPage;
  selected: string[];
  locked: boolean;
  onPillar: (page: DiscoveredClusterPage) => void;
  onMember: (url: string) => void;
}

export function DiscoveryResults({
  pages,
  actions,
}: {
  pages: DiscoveredClusterPage[];
  actions?: DiscoveryActions;
}) {
  const [limit, setLimit] = useState(10);
  const [type, setType] = useState("");
  const counts = new Map<string, number>();
  for (const page of pages) {
    const key = pageTypeOf(page);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const shown =
    type && counts.has(type)
      ? pages.filter((page) => pageTypeOf(page) === type)
      : pages;
  const overlaps = sharedQueries(shown);
  const pillar =
    actions?.pillar ?? pages.find((page) => page.url === actions?.pillarUrl);
  const suggested = pillar
    ? suggestClusterPages(
        pillar,
        verifiedInventory(pages).filter((p) => relevantSupport(pillar, p)),
      )
    : [];
  const recommended = new Set(suggested.map((page) => page.url));
  const ordered = (
    pillar
      ? [
          ...pages.filter((page) => page.url === pillar.url),
          ...suggested,
          ...pages.filter(
            (page) => page.url !== pillar.url && !recommended.has(page.url),
          ),
        ]
      : pages
  ).filter((page) => shown === pages || pageTypeOf(page) === type);
  return (
    <div className="space-y-3">
      <label className="flex items-center flex-wrap gap-2 text-sm">
        نوع صفحه
        <select
          className="select select-sm select-bordered max-w-full"
          value={shown === pages ? "" : type}
          onChange={(event) => {
            setType(event.target.value);
            setLimit(10);
          }}
        >
          <option value="">همهٔ صفحات ({number(pages.length)})</option>
          {Object.entries(typeLabels).map(([key, label]) =>
            counts.has(key) ? (
              <option key={key} value={key}>
                {label} ({number(counts.get(key)!)})
              </option>
            ) : null,
          )}
        </select>
      </label>
      {!!overlaps.length && (
        <details className="rounded-lg border border-warning/40 p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            نیازمند بررسی هم‌پوشانی · {number(overlaps.length)} عبارت مشترک
          </summary>
          <p className="my-2">
            این صفحات در همین دریافت برای یک عبارت دیده شده‌اند. پیش از نوشتن
            مقالهٔ تازه، هدف هر صفحه را مقایسه کنید. این نشانه به‌تنهایی تداخل
            را ثابت نمی‌کند.
          </p>
          <ul className="max-h-64 space-y-2 overflow-auto">
            {overlaps.map(([term, group]) => (
              <li key={term}>
                <strong>{term}</strong>
                <ul className="list-inside list-disc">
                  {group.map((page) => (
                    <li key={page.url}>
                      <a
                        href={page.url}
                        className="link break-all"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {page.title} · <bdi>{page.url}</bdi>
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </details>
      )}
      {actions && (
        <p className="text-sm">
          {actions.pillarUrl
            ? suggested.length
              ? "صفحات پیشنهادی برای پیلار در ابتدای فهرست مشخص شده‌اند. انتخاب‌ها را بررسی و سپس ذخیره کنید."
              : "در این دریافت پیشنهادی برای پیلار پیدا نشد. همچنان می‌توانید صفحه‌ای را دستی انتخاب کنید."
            : "ابتدا یک صفحهٔ مرجع را به‌عنوان پیلار انتخاب کنید. سپس صفحات پشتیبانش را اضافه کنید."}
        </p>
      )}
      <ul className="space-y-2">
        {ordered.slice(0, limit).map((page) => (
          <li
            key={page.url}
            className="space-y-2 rounded-lg border border-base-300 p-3"
          >
            <a
              className="link font-medium"
              href={page.url}
              target="_blank"
              rel="noreferrer"
            >
              {page.title}
            </a>
            <bdi dir="ltr" className="block break-all text-xs">
              {page.url}
            </bdi>
            {pillar && recommended.has(page.url) && (
              <p className="text-sm font-medium text-primary">
                پیشنهاد برای «{pillar.title}» براساس متن یا جست‌وجوی مشترک
              </p>
            )}
            {pillar && !recommended.has(page.url) && (
              <span className="block text-sm font-medium">
                {clusterReviewReason(pillar, page)}
              </span>
            )}
            <PageEvidence page={page} />
            {page.gsc && page.gsc.terms.length > 3 && (
              <details className="text-xs">
                <summary className="cursor-pointer">
                  همهٔ عبارت‌های ثبت‌شده
                </summary>
                <p className="my-2 max-h-32 overflow-auto leading-6">
                  {page.gsc.terms.join("، ")}
                </p>
              </details>
            )}
            {actions && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={actions.locked || !!actions.pillarUrl}
                  onClick={() => actions.onPillar(page)}
                >
                  {actions.pillarUrl === page.url
                    ? "پیلار انتخاب‌شده"
                    : "انتخاب به‌عنوان پیلار"}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  disabled={
                    actions.locked ||
                    !actions.pillarUrl ||
                    actions.pillarUrl === page.url ||
                    actions.selected.includes(page.url) ||
                    actions.selected.length >= 20
                  }
                  onClick={() => actions.onMember(page.url)}
                >
                  {actions.selected.includes(page.url)
                    ? "به کلاستر اضافه شد"
                    : "افزودن به کلاستر"}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {ordered.length > limit && (
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setLimit(limit + 10)}
        >
          نمایش صفحات بیشتر ({number(ordered.length - limit)} باقی‌مانده)
        </button>
      )}
      {actions?.pillarUrl && (
        <a
          className="btn btn-primary btn-sm"
          href="#cluster-editor"
          onClick={() => {
            const el =
              document.querySelector<HTMLDetailsElement>("#cluster-editor");
            if (el) el.open = true;
          }}
        >
          بررسی و ذخیرهٔ گروه
        </a>
      )}
    </div>
  );
}
