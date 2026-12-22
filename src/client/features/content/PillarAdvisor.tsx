import { PillarResearch, useStudyMembers } from "./PillarResearch";
import { LoadingStatus } from "@/client/components/LoadingStatus";
import {
  ProposalSources,
  SavedPageEvidence,
  PageEvidence,
  SearchReview,
} from "./PillarSearchDetails";
import { PillarGroupPreview } from "./PillarGroupPreview";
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
  onTopic?: (topic: string) => void;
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
      <h3 className="font-bold">پیشنهاد خودکار پیلار و کلاستر</h3>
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
          placeholder="بررسی موضوع دلخواه"
          onChange={(e) => setTerm(e.target.value)}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!term.trim()}
        >
          ساخت پیشنهاد
        </button>
      </form>
      {query && (
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => {
            setTerm("");
            setQuery("");
          }}
        >
          بازگشت به پیشنهادهای سایت
        </button>
      )}
      <PillarAdvisor
        {...props}
        keyword={query}
        key={query}
        onTopic={(topic) => {
          setQuery(topic);
          setTerm(topic);
        }}
      />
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

function selectedLabel(groups: ContentCluster[], keyword: string) {
  return groups.some((g) =>
    g.pillar.pillarTopics?.some((t) => phraseKey(t) === phraseKey(keyword)),
  )
    ? "گروه ثبت‌شده"
    : "پیش‌نمایش · هنوز ذخیره نشده";
}

export function PillarAdvisor({
  projectId,
  keyword: requested,
  onEdit,
  disabled,
  onTopic,
}: Props) {
  const client = useQueryClient();
  const [showAll, setShowAll] = useState(false);
  const map = useQuery({
    queryKey: ["contentClusters", projectId],
    queryFn: () => getContentClusters({ data: { projectId } }),
    staleTime: 60000,
  });
  const result = useQuery({
    queryKey: ["pillarAdvice", projectId, requested, map.data?.domain],
    queryFn: () =>
      getPillarSuggestions({ data: { projectId, keyword: requested } }),
    enabled: !!map.data?.domain,
    staleTime: 300000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const keyword = result.data?.keyword ?? requested;
  const studyMembers = useStudyMembers(
    projectId,
    keyword,
    map.data?.domain,
    result.data?.inspected,
  );
  const save = useMutation({
    mutationFn: ({
      choice: { page, aliases },
      members,
      expected,
    }: {
      choice: Choice;
      members: ContentCluster["pages"];
      expected: ContentCluster | null;
    }) =>
      approvePillar({
        data: { projectId, keyword, page, aliases, members, expected },
      }),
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
      <p className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm font-medium text-primary">
        <LoadingStatus>
          {requested
            ? "ساخت گروه پیشنهادی برای «" + requested + "»…"
            : "بررسی کلمات و صفحات همین پروژه برای ساخت گروه…"}
        </LoadingStatus>
      </p>
    );
  if (!result.data) return null;
  if (!keyword)
    return <p role="status">موضوعی پیدا نشد. یک عبارت را بررسی کنید.</p>;
  const { choices, inspected } = result.data;
  const groups = map.data?.clusters ?? [];
  const bound = groups.find((g) =>
    g.pillar.pillarTopics?.some((t) => phraseKey(t) === phraseKey(keyword)),
  );
  return (
    <div className="space-y-2 text-sm leading-6">
      {(result.data.topics?.length ?? 0) > 1 && onTopic && (
        <label className="flex flex-wrap gap-2 items-center">
          موضوع پیشنهادی سایت
          <select
            className="select select-sm max-w-full"
            value={keyword}
            disabled={save.isPending}
            onChange={(event) => onTopic(event.target.value)}
          >
            {result.data.topics.map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="font-semibold">
        {keyword} · {selectedLabel(groups, keyword)}
      </p>
      <p className="text-base-content/75">
        <ProposalSources data={result.data} />
        <button
          type="button"
          className="btn btn-ghost btn-xs ms-1"
          disabled={result.isFetching || save.isPending}
          onClick={() => void result.refetch()}
        >
          {result.isFetching ? (
            <LoadingStatus>در حال بررسی…</LoadingStatus>
          ) : (
            "بررسی دوباره"
          )}
        </button>
      </p>
      <SearchReview data={result.data} />
      <PillarResearch
        key={JSON.stringify([projectId, keyword])}
        keyword={keyword}
        projectId={projectId}
        domain={map.data?.domain}
        pages={inspected}
        bound={bound}
        choices={choices}
      />
      {result.data.incomplete && choices.length > 0 && (
        <p className="text-xs text-base-content/70">
          فقط صفحات خوانده‌شده پیشنهاد شده‌اند. برای بقیه «بررسی دوباره» را
          بزنید.
        </p>
      )}
      {!choices.length && (
        <p role="status">
          {result.data.incomplete
            ? "خواندن متن برخی صفحات ممکن نشد. دوباره بررسی کنید."
            : "صفحهٔ مرتبط با متن کافی پیدا نشد. صفحات صرفاً تصویری از پیشنهادها کنار گذاشته می‌شوند."}
        </p>
      )}
      {choices.filter((c) => c.metric?.clicks).length > 1 && (
        <p>
          چند صفحه برای این عبارت کلیک گرفته‌اند. پیش از نگارش، هم‌پوشانی را
          بررسی کنید.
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
                  عبارت دقیق · {num(metric.clicks)} کلیک ·{" "}
                  {num(metric.impressions)} نمایش · میانگین جایگاه{" "}
                  {num(metric.position)}
                </p>
              )}
              <PageEvidence info={choice.insight} />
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
                <SavedPageEvidence pages={existing.pages} choice={choice} />
              )}
            </div>
            {map.data?.canManage && !disabled && (
              <div className="flex w-full min-w-0 gap-2 flex-wrap">
                {(!bound || existing === bound) && (
                  <PillarGroupPreview
                    key={page.url + ":" + result.dataUpdatedAt}
                    members={studyMembers(choice.members)}
                    groups={groups}
                    existing={existing}
                    selected={selected}
                    pending={save.isPending || result.isFetching}
                    saving={
                      save.isPending &&
                      save.variables?.choice.page.url === page.url
                    }
                    onApprove={(members) =>
                      save.mutate({
                        choice,
                        members,
                        expected: existing ?? null,
                      })
                    }
                  />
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
      {save.data === "saved" && bound && (
        <p role="status" className="text-success">
          گروه در نقشهٔ همین پروژه ذخیره شد. تغییری در سایت منتشر نشد.
        </p>
      )}
      {save.data === "conflict" && (
        <p role="alert">
          عبارت یا نشانی تکراری است یا ظرفیت گروه پر شده است. نقشه را بررسی
          کنید.
        </p>
      )}
      {(save.isError || save.data === "invalid" || save.data === "stale") && (
        <p role="alert">پیلار ثبت نشد. نقشه و نشانی را دوباره بررسی کنید.</p>
      )}
    </div>
  );
}
