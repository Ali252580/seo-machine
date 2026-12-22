import { Link } from "@tanstack/react-router";
import {
  skipToken,
  useMutation,
  useQueryClient,
  useQuery,
} from "@tanstack/react-query";
import { LoadingStatus } from "@/client/components/LoadingStatus";
import {
  getErrorCode,
  getStandardErrorMessage,
} from "@/client/lib/error-messages";
import {
  researchDestinations,
  type ResearchPage,
} from "@/shared/researchDigest";
import type { ContentCluster } from "@/shared/contentClusters";
import type { getPillarSuggestions } from "@/serverFunctions/keywordPillar";
type Choice = NonNullable<
  Awaited<ReturnType<typeof getPillarSuggestions>>
>["choices"][number];
import { ResearchBrief } from "./ResearchBrief";
import {
  pillarStudyKey,
  searchSources,
  studySources,
  type PillarStudy,
} from "./researchQueries";

export function useStudyMembers(
  projectId: string,
  keyword: string,
  domain?: string | null,
  inspected?: ResearchPage[],
) {
  const study = useQuery<PillarStudy>({
    queryKey: pillarStudyKey(projectId, keyword),
    queryFn: skipToken,
    enabled: false,
  });
  const matches = researchDestinations(
    domain ?? "",
    keyword,
    inspected ?? [],
    study.data?.reading?.topics ?? [],
  );
  return (members: Choice["members"] = []) =>
    members.map((member) => {
      const support = matches.find((t) => t.page?.url === member.page.url);
      return support
        ? {
            ...member,
            reason:
              member.reason +
              " · " +
              support.term +
              " در " +
              support.evidence.length.toLocaleString("fa-IR") +
              " منبع",
          }
        : member;
    });
}
export function PillarResearch({
  projectId,
  domain,
  keyword,
  pages,
  choices,
  bound,
}: {
  projectId: string;
  domain?: string | null;
  keyword: string;
  pages: ResearchPage[];
  bound?: ContentCluster;
  choices: Choice[];
}) {
  const pillar =
    bound?.pillar ??
    choices.find((c) => c.approved)?.page ??
    (choices[0]?.priority >= 2 ? choices[0].page : undefined);
  const client = useQueryClient();
  const queryKey = pillarStudyKey(projectId, keyword);
  const report = useQuery<PillarStudy>({
    queryKey,
    queryFn: skipToken,
    enabled: false,
    staleTime: 900000,
    gcTime: 900000,
  });
  const run = useMutation({
    retry: false,
    mutationFn: async (projectOnly: boolean) => {
      const search = await searchSources(
        client,
        projectId,
        keyword,
        projectOnly,
      );
      const reading = await studySources(
        client,
        projectId,
        keyword,
        search.items,
      );
      return { search, reading };
    },
    onSuccess: (data) => client.setQueryData(queryKey, data),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["billing-account"] });
    },
  });
  if (!domain || keyword.length < 2 || keyword.length > 100) return null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="btn btn-sm btn-outline"
          type="button"
          disabled={run.isPending}
          onClick={() => run.mutate(true)}
        >
          تحقیق از رقبای پروژه
        </button>
        <button
          className="btn btn-sm btn-outline btn-primary"
          type="button"
          disabled={run.isPending}
          onClick={() => run.mutate(false)}
        >
          تحقیق گسترده در وب با OpenAI
        </button>
        <span className="text-xs text-base-content/70">
          جست‌وجوی وب با توجه به کلمات مرتبط پروژه، تا ۴ بار از ابزار جست‌وجوی
          OpenAI استفاده می‌کند و هزینه دارد.
        </span>
      </div>
      {run.isPending && (
        <LoadingStatus>
          {run.variables
            ? "در حال بررسی منابع رقبا…"
            : "در حال جست‌وجوی وب با OpenAI و خواندن منابع…"}
        </LoadingStatus>
      )}
      {run.error && (
        <p role="alert">
          {getStandardErrorMessage(run.error)}
          {getErrorCode(run.error) === "INSUFFICIENT_CREDITS" && (
            <>
              {" "}
              <a
                className="link"
                href="/billing"
                target="_blank"
                rel="noopener noreferrer"
              >
                مشاهدهٔ کیف پول فضای کاری
              </a>
            </>
          )}
        </p>
      )}
      {report.data?.reading && !run.isPending && !run.error && (
        <>
          {report.data.search.items.length === 0 ? (
            <p role="status">
              {report.data.search.provider === "openai"
                ? "جست‌وجوی OpenAI منبع قابل استفاده‌ای برنگرداند. عبارت دقیق‌تری وارد کنید."
                : "منبعی پیدا نشد. دامنهٔ رقبا را در زمینهٔ پروژه بررسی کنید."}
            </p>
          ) : (
            <ResearchBrief
              projectId={projectId}
              keyword={keyword}
              reading={report.data.reading}
              provider={report.data.search.provider}
              domain={domain}
              pages={pages}
            />
          )}
          {report.data.reading.references.length >= 2 && (
            <Link
              className="btn btn-primary btn-sm"
              to="/p/$projectId/content"
              params={{ projectId }}
              search={{
                keyword,
                title: pillar?.title ?? keyword,
                ...(pillar
                  ? { page: pillar.url }
                  : { mode: "article" as const }),
              }}
            >
              {pillar ? "بررسی طرح بهبود پیلار" : "بررسی طرح مقاله"}
            </Link>
          )}
        </>
      )}
    </div>
  );
}
