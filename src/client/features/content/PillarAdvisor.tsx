import { useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { ExternalUrlCell } from "@/client/components/table/url";
import {
  getPillarSuggestions,
  approvePillar,
} from "@/serverFunctions/keywordPillar";
import { getContentClusters } from "@/serverFunctions/contentClusters";
import {
  clusterLinkUrlKey,
  type DiscoveredClusterPage,
  type ContentCluster,
} from "@/shared/contentClusters";
import { pageTypeOf, typeLabels } from "@/shared/clusterPageType";
import { phraseKey } from "@/shared/iranKeywordResearch";

type Props = {
  projectId: string;
  keyword: string;
  onEdit?: (group: ContentCluster, inspected: DiscoveredClusterPage[]) => void;
  disabled?: boolean;
};
type Choice = NonNullable<
  Awaited<ReturnType<typeof getPillarSuggestions>>
>["choices"][number];
const num = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });

export function PillarSearch(props: Props) {
  if (props.keyword) return <PillarAdvisor {...props} />;
  return <SearchBox {...props} />;
}
function SearchBox(props: Props) {
  const [term, setTerm] = useState(props.keyword);
  const [query, setQuery] = useState(props.keyword);
  const client = useQueryClient();
  return (
    <section className="space-y-3 rounded-xl border border-base-300 p-3">
      <h3 className="font-bold">پیدا کردن پیلار موجود</h3>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (query === term.trim())
            void client.invalidateQueries({
              queryKey: ["pillarAdvice", props.projectId, query],
            });
          setQuery(term.trim());
        }}
      >
        <input
          aria-label="عبارت پیلار برای بررسی"
          className="input min-w-0 flex-1"
          maxLength={100}
          value={term}
          dir="auto"
          placeholder="عبارت اصلی را وارد کنید"
          onChange={(e) => setTerm(e.target.value)}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!term.trim()}
        >
          بررسی صفحات
        </button>
      </form>
      {query && query === term.trim() && (
        <PillarAdvisor {...props} keyword={query} key={query} />
      )}
    </section>
  );
}

function evidence(c: Choice) {
  if (c.approved) return "پیلار تأییدشده";
  if (c.narrow) return "موضوع محدودتر یا نوع صفحه متفاوت است";
  if (c.most) return "بیشترین کلیک برای همین عبارت";
  if (c.fit === 3) return "موضوع در متن اصلی صفحه آمده است";
  if (c.fit === 2) return "موضوع مرتبط";
  if (c.fit === 1) return "تطابق در گزارش قبلی";
  return "نمایش برای همین عبارت";
}

export function PillarAdvisor({ projectId, keyword, onEdit, disabled }: Props) {
  const client = useQueryClient();
  const [showAll, setShowAll] = useState(false);
  const map = useQuery({
    queryKey: ["contentClusters", projectId],
    queryFn: () => getContentClusters({ data: { projectId } }),
    staleTime: 60000,
  });
  const result = useQuery({
    queryKey: ["pillarAdvice", projectId, keyword],
    queryFn: () => getPillarSuggestions({ data: { projectId, keyword } }),
    enabled: !!keyword && !!map.data?.domain,
    staleTime: 300000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const save = useMutation({
    mutationFn: ({ page, aliases }: Choice) =>
      approvePillar({ data: { projectId, keyword, page, aliases } }),
    onSuccess: async () => {
      await Promise.all(
        [
          "contentClusters",
          "pillarAdvice",
          "clusterGoogleIdeas",
          "writingPages",
        ].map((scope) =>
          client.invalidateQueries({
            queryKey: [scope, projectId],
            refetchType: scope === "pillarAdvice" ? "none" : "active",
          }),
        ),
      );
    },
  });
  if (map.isError || result.isError)
    return (
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => void (map.isError ? map : result).refetch()}
      >
        بررسی پیلار انجام نشد، تلاش دوباره
      </button>
    );
  if (map.data && !map.data.domain)
    return <p>برای بررسی صفحهٔ موجود ابتدا دامنهٔ پروژه را تنظیم کنید.</p>;
  if (result.isPending)
    return (
      <p role="status" className="text-sm">
        بررسی «{keyword}» در سرچ کنسول و صفحات همین سایت…
      </p>
    );
  if (!result.data) return null;
  const { status, choices, hasMetrics, source, inspected } = result.data;
  const groups = map.data?.clusters ?? [];
  const bound = groups.find((g) =>
    g.pillar.pillarTopics?.some((t) => phraseKey(t) === phraseKey(keyword)),
  );
  return (
    <div className="space-y-2 text-sm leading-6">
      <p className="text-base-content/75">
        «{keyword}» ·{" "}
        {status === "connected"
          ? hasMetrics
            ? "سرچ کنسول · جست‌وجوی وب، سه ماه اخیر، همین عبارت"
            : "سرچ کنسول برای همین عبارت در سه ماه اخیر داده‌ای برنگرداند."
          : status === "disconnected"
            ? "سرچ کنسول متصل نیست. بررسی براساس صفحات سایت انجام شد."
            : "آمار سرچ کنسول در دسترس نبود. فقط صفحات سایت بررسی شدند."}
        {source === "links" && " · بررسی لینک‌های داخلی سایت"}
        {source === "xml" && " · نقشهٔ عمومی سایت"}
        {source === "gsc" && " · نقشهٔ ثبت‌شده در سرچ کنسول"}
        {source !== "gsc" && !!result.data.registered && (
          <span className="block">
            نقشه در سرچ کنسول ثبت شده، اما فهرست صفحات از آن دریافت نشد.
          </span>
        )}
        {result.data.registered === null && status !== "disconnected" && (
          <span className="block">دریافت فهرست نقشه‌ها از گوگل کامل نشد.</span>
        )}
        {source === "none" && " · بررسی محدود به داده‌های موجود پروژه"}
        <button
          type="button"
          className="btn btn-ghost btn-xs ms-1"
          disabled={result.isFetching || save.isPending}
          onClick={() => void result.refetch()}
        >
          {result.isFetching ? "در حال بررسی…" : "بررسی دوباره"}
        </button>
      </p>
      {!choices.length && (
        <p role="status">
          {result.data.incomplete
            ? "خواندن متن برخی صفحات ممکن نشد. دوباره بررسی کنید."
            : "صفحهٔ مرتبط با متن کافی پیدا نشد. صفحات صرفاً تصویری از پیشنهادها کنار گذاشته می‌شوند."}
        </p>
      )}
      {choices.filter((c) => c.metric?.clicks).length > 1 && (
        <p>
          چند صفحه برای همین عبارت کلیک گرفته‌اند. پیش از تولید محتوای تازه،
          هم‌پوشانی آن‌ها را بررسی کنید.
        </p>
      )}
      {choices.map((choice, i) => {
        if (i > 0 && !showAll && !choice.most && !choice.approved) return null;
        const { page, metric, aliases } = choice;
        const urls = new Set(
          [page.url, ...aliases].map((url) => clusterLinkUrlKey(url)),
        );
        const existing = groups.find((g) =>
          urls.has(clusterLinkUrlKey(g.pillar.url)),
        );
        const selected =
          !!existing &&
          existing === bound &&
          clusterLinkUrlKey(page.url) ===
            clusterLinkUrlKey(existing.pillar.url);
        return (
          <article
            key={page.url}
            className={
              "rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 " +
              (i ? "bg-base-200/50" : "bg-primary/5 border border-primary/20")
            }
          >
            <div className="min-w-0 flex-1 basis-56">
              <div className="text-xs leading-6">
                {selected
                  ? "پیلار ثبت‌شده"
                  : i === 0 && choice.priority >= 2
                    ? "پیشنهاد اول"
                    : "گزینهٔ قابل بررسی"}{" "}
                · {evidence(choice)}
                {pageTypeOf(page) !== "unknown" &&
                  " · " + typeLabels[pageTypeOf(page)]}
              </div>
              <ExternalUrlCell
                value={page.url}
                label={page.title.split(/[|｜»]/)[0].trim() || page.title}
                className="inline-flex max-w-full items-center gap-1 link link-primary font-semibold"
              />
              {metric && (
                <p>
                  {num(metric.clicks)} کلیک · {num(metric.impressions)} نمایش ·
                  میانگین جایگاه {num(metric.position)}
                </p>
              )}
              {choice.most && choice.narrow && (
                <p>
                  بیشترین کلیک را دارد، اما ممکن است برای کل موضوع مناسب نباشد.
                </p>
              )}
              {!!aliases.length && (
                <p className="text-xs">
                  نشانی اصلی اعلام‌شدهٔ سایت · آدرس‌های معادل یکجا بررسی شدند.
                </p>
              )}
              {existing && (
                <p>
                  این پیلار قبلاً گروه دارد. {num(existing.pages.length)} صفحهٔ
                  پشتیبان حفظ می‌شود.
                </p>
              )}
            </div>
            {map.data?.canManage && !disabled && (
              <div className="flex gap-2 flex-wrap">
                {!selected && (!bound || existing === bound) && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline btn-primary"
                    disabled={save.isPending}
                    onClick={() => save.mutate(choice)}
                  >
                    {existing
                      ? "تأیید و اتصال به گروه موجود"
                      : "تأیید و ثبت پیلار"}
                  </button>
                )}
                {existing && onEdit && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => onEdit(existing, inspected)}
                    disabled={save.isPending}
                  >
                    تکمیل گروه موجود
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
      {choices.some((c, i) => i > 0 && !c.most && !c.approved) && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? "بستن گزینه‌های دیگر" : "مقایسه با صفحات دیگر"}
        </button>
      )}
      {save.data === "saved" && (
        <p role="status" className="text-success">
          پیلار در نقشه ثبت شد. تغییری در سایت منتشر نشد.
        </p>
      )}
      {save.data === "conflict" && (
        <p role="alert">
          عبارت یا نشانی با گروه موجود تداخل دارد یا ظرفیت تکمیل شده است. ابتدا
          گروه‌های نقشه را بررسی کنید.
        </p>
      )}
      {(save.isError || save.data === "invalid" || save.data === "stale") && (
        <p role="alert">پیلار ثبت نشد. نقشه و نشانی را دوباره بررسی کنید.</p>
      )}
    </div>
  );
}
