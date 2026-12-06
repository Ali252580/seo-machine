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
    "برای یکی از عبارت‌ها ده نتیجهٔ ارگانیک یکتا در دسترس نبود. ارتباط را دستی بررسی کنید.",
  "same-target":
    "نتایج بسیار شبیه‌اند. پیش از افزودن این صفحه، بررسی کنید که یک صفحه بتواند پاسخ هر دو عبارت را بدهد.",
  cluster:
    "نتایج از قرار گرفتن این دو موضوع در یک کلاستر پشتیبانی می‌کنند. هر صفحه باید به پرسش مشخصی پاسخ دهد.",
  link: "ارتباط محدود است. اگر لینک برای خواننده مفید است، لینک داخلی بین دو موضوع را بررسی کنید.",
  separate:
    "اشتراک کمی دیده شد. این دو عبارت را به‌عنوان موضوع‌های جدا بررسی کنید.",
};

export function ClusterSerpReview({
  projectId,
  pillar,
  pages,
}: {
  projectId: string;
  pillar: DiscoveredClusterPage;
  pages: DiscoveredClusterPage[];
}) {
  const [url, setUrl] = useState("");
  const candidate = pages.find(
    (page) => page.url === url && page.url !== pillar.url,
  );
  return (
    <details className="space-y-3 rounded-lg border border-base-300 p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        بررسی دقیق ارتباط با نتایج گوگل
      </summary>
      <p>
        برای تصمیم دربارهٔ یک صفحه، ده نتیجهٔ ارگانیک اول دو عبارت را در بازار
        همین پروژه مقایسه کنید.
      </p>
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
                {page.title} · {page.url}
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
        با اجرای مقایسه، حداکثر دو استعلام DataForSEO انجام می‌شود و ممکن است از
        اعتبار پروژه کم شود. در صورت وجود نتیجهٔ معتبر در کش، همان استفاده
        می‌شود.
      </p>
      <button
        className="btn btn-sm btn-outline"
        type="button"
        disabled={!valid || compare.isPending}
        onClick={() => compare.mutate()}
      >
        {compare.isPending ? "در حال مقایسه…" : "مقایسهٔ نتایج دو عبارت"}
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
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="link break-all"
                    >
                      <bdi>{url}</bdi>
                    </a>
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
