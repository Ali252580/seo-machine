import { LoadingStatus } from "@/client/components/LoadingStatus";
import { PageEvidence, type Insight } from "./PillarSearchDetails";
import { useState } from "react";
import { ExternalUrlCell } from "@/client/components/table/url";
import { pageTypeLabel } from "@/shared/clusterPageType";
import {
  clusterLinkUrlKey,
  type ContentCluster,
} from "@/shared/contentClusters";

type Member = {
  page: ContentCluster["pages"][number];
  reason: string;
  insight?: Insight | null;
};
export function PillarGroupPreview({
  members,
  groups,
  existing,
  selected,
  pending,
  saving,
  onApprove,
}: {
  members: Member[];
  groups: ContentCluster[];
  existing?: ContentCluster;
  selected: boolean;
  pending: boolean;
  saving?: boolean;
  onApprove: (pages: ContentCluster["pages"]) => void;
}) {
  const [excluded, setExcluded] = useState<string[]>(() =>
    members.filter((m) => m.insight?.review).map((m) => m.page.url),
  );
  const used = new Set(
    groups.flatMap((g) =>
      [g.pillar, ...g.pages].map((p) => clusterLinkUrlKey(p.url)),
    ),
  );
  const capacity = 20 - (existing?.pages.length ?? 0);
  const options = members
    .filter((m) => !used.has(clusterLinkUrlKey(m.page.url)))
    .slice(0, capacity);
  const included = options
    .filter((m) => !excluded.includes(m.page.url))
    .map((m) => m.page);
  const count = included.length.toLocaleString("fa-IR");
  if (selected && !options.length)
    return (
      <p className="text-sm">صفحهٔ پشتیبان تازه‌ای برای افزودن پیدا نشد.</p>
    );
  return (
    <div className="w-full min-w-0 space-y-3">
      {options.length ? (
        <fieldset
          disabled={pending}
          className="min-w-0 [overflow-wrap:anywhere]"
        >
          <legend className="font-semibold">
            صفحه‌های پشتیبان پیشنهادی · {count} انتخاب شده
          </legend>
          <ul className="divide-y divide-base-300">
            {options.map(({ page, reason, insight }) => (
              <li key={page.url} className="flex items-start gap-3 py-2">
                <input
                  type="checkbox"
                  className="checkbox checkbox-primary checkbox-sm mt-1 shrink-0"
                  aria-label={"افزودن " + page.title}
                  checked={!excluded.includes(page.url)}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setExcluded((old) =>
                      checked
                        ? old.filter((url) => url !== page.url)
                        : [...old, page.url],
                    );
                  }}
                />
                <div className="min-w-0">
                  <ExternalUrlCell
                    value={page.url}
                    label={page.title}
                    className="inline-flex max-w-full items-center gap-1 link link-primary font-semibold [&>span]:whitespace-normal"
                  />
                  <p className="text-xs leading-6 text-base-content/75">
                    {pageTypeLabel(page)} · {reason}
                  </p>
                  <PageEvidence info={insight} />
                </div>
              </li>
            ))}
          </ul>
        </fieldset>
      ) : (
        <p>
          {capacity
            ? "صفحهٔ پشتیبان مرتبط با متن کافی پیدا نشد."
            : "ظرفیت ۲۰ صفحهٔ پشتیبان این گروه تکمیل است."}
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary btn-sm min-h-9 h-auto max-w-full whitespace-normal py-1"
        disabled={pending || (selected && !included.length)}
        onClick={() => onApprove(included)}
      >
        {saving ? (
          <LoadingStatus>در حال ثبت گروه…</LoadingStatus>
        ) : included.length ? (
          existing ? (
            "تأیید و افزودن " + count + " صفحه به گروه"
          ) : (
            "تأیید و ذخیرهٔ گروه با " + count + " پشتیبان"
          )
        ) : existing ? (
          "تأیید و اتصال به گروه موجود"
        ) : (
          "تأیید و ذخیرهٔ فقط پیلار"
        )}
      </button>
    </div>
  );
}
