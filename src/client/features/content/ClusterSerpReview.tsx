import { LoadingStatus } from "@/client/components/LoadingStatus";
import { ExternalUrlCell } from "@/client/components/table/url";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { getSerpAnalysis } from "@/serverFunctions/keywords";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  normalizeTopicText,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";
import { compareClusterSerps } from "@/shared/clusterSerpComparison";

const guidance = {
  incomplete:
    "۱۰ نتیجهٔ ارگانیک متمایز برای هر دو عبارت در دسترس نبود. ارتباط را دستی بررسی کنید.",
  "same-target": "نتایج خیلی شبیه‌اند. آیا یک صفحه پاسخ هر دو عبارت را می‌دهد؟",
  cluster:
    "این دو موضوع می‌توانند در یک کلاستر باشند. برای هر صفحه هدف جداگانه تعیین کنید.",
  link: "ارتباط محدود است. فقط اگر به خواننده کمک می‌کند، لینک بدهید.",
  separate: "اشتراک کم است. عبارت‌ها را جدا بررسی کنید.",
};

export function ClusterSerpReview({
  projectId,
  pillar,
  pages,
  selected = [],
  onAdd,
}: {
  projectId: string;
  pillar: DiscoveredClusterPage;
  pages: DiscoveredClusterPage[];
  selected?: string[];
  onAdd?: (url: string) => void;
}) {
  const [url, setUrl] = useState("");
  const candidate = pages.find(
    (page) => page.url === url && page.url !== pillar.url,
  );
  return (
    <details
      open={!!onAdd}
      className="space-y-3 rounded-lg border border-base-300 p-3 text-sm"
    >
      <summary className="cursor-pointer font-medium">
        بررسی دقیق ارتباط با نتایج گوگل
      </summary>
      <p>۱۰ نتیجهٔ اول ارگانیک دو عبارت را در بازار پروژه مقایسه کنید.</p>
      <label className="block">
        صفحهٔ مورد مقایسه
        <select
          aria-label="صفحهٔ مورد مقایسه"
          className="select select-bordered mt-1 w-full"
          value={candidate?.url ?? ""}
          onChange={(event) => setUrl(event.target.value)}
        >
          <option value="">انتخاب صفحه</option>
          {pages
            .filter((page) => page.url !== pillar.url)
            .map((page) => (
              <option key={page.url} value={page.url}>
                {page.title}
              </option>
            ))}
        </select>
      </label>
      {candidate && (
        <ComparePair
          key={candidate.url}
          projectId={projectId}
          pillar={pillar}
          candidate={candidate}
        />
      )}
      {candidate && onAdd && (
        <button
          type="button"
          className="btn btn-sm btn-outline"
          onClick={() => onAdd(candidate.url)}
          disabled={selected.includes(candidate.url)}
        >
          {selected.includes(candidate.url)
            ? "در پیش‌نویس است"
            : "افزودن به پشتیبان‌ها"}
        </button>
      )}
    </details>
  );
}
function ComparePair({
  projectId,
  pillar,
  candidate,
}: {
  projectId: string;
  pillar: DiscoveredClusterPage;
  candidate: DiscoveredClusterPage;
}) {
  const [left, setLeft] = useState(pillar.gsc?.terms[0] || pillar.title);
  const [right, setRight] = useState(
    candidate.gsc?.terms.find(
      (term) => normalizeTopicText(term) !== normalizeTopicText(left),
    ) || candidate.title,
  );
  const compare = useMutation({
    retry: false,
    mutationFn: async () => {
      const [a, b] = await Promise.all(
        [left.trim(), right.trim()].map((keyword) =>
          getSerpAnalysis({ data: { projectId, keyword, depth: 20 } }),
        ),
      );
      return compareClusterSerps(a.items, b.items);
    },
  });
  const valid =
    normalizeTopicText(left) &&
    normalizeTopicText(right) &&
    normalizeTopicText(left) !== normalizeTopicText(right);
  const result = compare.data;
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {[
          { label: "عبارت پیلار", value: left, set: setLeft },
          { label: "عبارت صفحهٔ پشتیبان", value: right, set: setRight },
        ].map((field) => (
          <label key={field.label}>
            {field.label}
            <input
              className="input input-bordered mt-1 w-full"
              value={field.value}
              maxLength={200}
              disabled={compare.isPending}
              onChange={(e) => {
                field.set(e.target.value);
                compare.reset();
              }}
            />
          </label>
        ))}
      </div>
      {!valid && <p>برای مقایسه، دو عبارت متفاوت وارد کنید.</p>}
      <p className="text-xs leading-6">
        مقایسه ممکن است تا دو درخواست هزینه‌دار به DataForSEO بفرستد. نتایج
        معتبر قبلی دوباره استفاده می‌شوند.
      </p>
      <button
        className="btn btn-sm btn-outline"
        type="button"
        disabled={!valid || compare.isPending}
        onClick={() => compare.mutate()}
      >
        {compare.isPending ? (
          <LoadingStatus>در حال مقایسه…</LoadingStatus>
        ) : (
          "مقایسهٔ نتایج دو عبارت"
        )}
      </button>
      {compare.error && (
        <p role="alert" className="text-error">
          {getStandardErrorMessage(compare.error)}
        </p>
      )}
      {result && (
        <div role="status" className="rounded-lg bg-base-200 p-3">
          <strong>
            {result.shared.length.toLocaleString("fa-IR")} نشانی مشترک
          </strong>
          <p>{guidance[result.verdict]}</p>
          <p className="text-xs">
            نتایج قابل مقایسه برای پیلار و صفحهٔ پشتیبان ·{" "}
            {result.leftCount.toLocaleString("fa-IR")} و{" "}
            {result.rightCount.toLocaleString("fa-IR")}
          </p>
          {!!result.shared.length && (
            <details>
              <summary className="cursor-pointer">دیدن نشانی‌های مشترک</summary>
              <ul className="space-y-1">
                {result.shared.map((url) => (
                  <li key={url}>
                    <ExternalUrlCell value={url} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
