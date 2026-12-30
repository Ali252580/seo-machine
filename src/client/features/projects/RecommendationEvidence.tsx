import { ChevronDown, ChartNoAxesColumn, Wrench } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { ExternalUrlCell, shortPageLabel } from "@/client/components/table/url";

const persian = (value: string) =>
  value.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

// Previously saved reports contain prose. Only interpret the known rank format;
// keep all other evidence visible verbatim, including unknown signals.
export function rivalDetails(text: string) {
  const [keyword, device, market, ours, rival, ...rest] = text.split(" · ");
  if (!keyword || !market || !["موبایل", "دسکتاپ"].includes(device))
    return null;
  const rank = /^(.+?) ([0-9۰-۹]+|—) ← ([0-9۰-۹]+|—)$/u;
  const own = rank.exec(ours ?? "");
  const other = rank.exec(rival ?? "");
  if (!own || own[1] !== "ما" || !other) return null;
  const last = rest.at(-1) ?? "";
  const gsc =
    /^سرچ کنسول صفحه در ۲۸ روز، همهٔ دستگاه‌ها، ([0-9۰-۹]+) کلیک و ([0-9۰-۹]+) نمایش$/u.exec(
      last,
    );
  return {
    keyword,
    device,
    market,
    rows: [own, other].map(([, name, previous, current]) => ({
      name,
      previous,
      current,
    })),
    rest: gsc ? rest.slice(0, -1) : rest,
    gsc: gsc ? { clicks: gsc[1], impressions: gsc[2] } : null,
  };
}
function Rank({ value }: { value: string }) {
  return (
    <span className="font-bold tabular-nums">
      {value === "—" ? (
        <span className="font-normal text-xs text-base-content/70">نامشخص</span>
      ) : (
        persian(value)
      )}
    </span>
  );
}
export function RecommendationEvidence({ text }: { text: string }) {
  const details = rivalDetails(text);
  if (!details)
    return (
      <ul className="grid gap-2 text-sm leading-7 text-base-content/85">
        {text.split("؛").map((part, i) => (
          <li
            className="border-s-2 border-primary/30 ps-2 [overflow-wrap:anywhere]"
            key={i}
          >
            {part
              .trim()
              .replace(/^GSC:\s*/, "سرچ کنسول · ")
              .replace(/^GA4:\s*/, "آنالیتیکس · ")
              .replace(
                /(^|\s)(\d+(?:\.\d+)?)(?=\s|[،.٪]|$)/g,
                (_, space: string, value: string) =>
                  space + persian(value).replace(".", "٫"),
              )}
          </li>
        ))}
      </ul>
    );
  return (
    <div className="min-w-0 space-y-2 text-sm leading-6 [overflow-wrap:anywhere]">
      <p className="font-medium">
        <bdi>{details.keyword}</bdi>
      </p>
      <p className="text-xs text-base-content/75">
        رتبهٔ ثبت‌شده در {details.device} · {details.market}
      </p>
      <table
        aria-label="مقایسهٔ جایگاه‌ها"
        className="w-full table-fixed text-start text-sm"
      >
        <thead>
          <tr className="text-xs text-base-content/75">
            <th className="w-[44%] py-1.5 text-start font-normal">سایت</th>
            <th className="font-normal">قبلی</th>
            <th className="font-normal">اخیر</th>
          </tr>
        </thead>
        <tbody>
          {details.rows.map(({ name, previous, current }) => (
            <tr key={name} className="border-t border-base-300">
              <th scope="row" className="py-2 pe-1 text-start font-medium">
                <bdi>{name}</bdi>
              </th>
              <td className="text-center">
                <Rank value={previous} />
              </td>
              <td className="text-center">
                <Rank value={current} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {details.rest.length > 0 && (
        <p className="text-xs leading-6 text-base-content/80">
          {details.rest.join(" · ")}
        </p>
      )}
      {details.gsc && (
        <div className="border-t border-base-300 pt-2">
          <p className="text-xs leading-6 text-base-content/75">
            سرچ کنسول · ۲۸ روز · همهٔ دستگاه‌ها
          </p>
          <p className="font-bold">
            {persian(details.gsc.clicks)} کلیک{" "}
            <span className="px-1 text-base-content/50">/</span>{" "}
            {persian(details.gsc.impressions)} نمایش
          </p>
        </div>
      )}
    </div>
  );
}

type Suggestion = {
  title: string;
  action: string;
  evidence: string;
  page?: string | null;
  pageTitle?: string | null;
  auditId?: string | null;
};
export function suggestionTitle(
  item: Pick<Suggestion, "title" | "page" | "pageTitle">,
) {
  const pageTitle =
    item.pageTitle?.split(/\s+[|»]\s+/u)[0] ||
    (item.page ? shortPageLabel(item.page) : "");
  return {
    pageTitle,
    primary:
      item.title === "بهبود صفحهٔ دارای فرصت رشد" && pageTitle
        ? "بهبود «" + pageTitle + "»"
        : item.title,
  };
}
export function TodayAction({
  item,
  projectId,
}: {
  item: Suggestion;
  projectId: string;
}) {
  const Icon = item.auditId ? Wrench : ChartNoAxesColumn;
  const { primary, pageTitle } = suggestionTitle(item);
  return (
    <details className="group/action min-w-0 border-t border-base-300 [overflow-wrap:anywhere]">
      <summary className="flex items-center gap-2 cursor-pointer list-none py-3 text-sm leading-6 [&::-webkit-details-marker]:hidden">
        <Icon size={17} className="shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1 font-semibold">{primary}</span>
        <ChevronDown
          className="size-4 shrink-0 text-base-content/75 group-open/action:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="space-y-3 pb-4 text-sm leading-7">
        {item.page && (
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm">
            <span className="text-base-content/70">صفحهٔ شما</span>
            <ExternalUrlCell value={item.page} label={pageTitle} wrap />
          </div>
        )}
        <p>{item.action}</p>
        <div className="rounded-xl bg-base-200/75 p-3">
          <RecommendationEvidence text={item.evidence} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs leading-6 text-base-content/75">
            {item.auditId ? "فنی · مستند به ممیزی" : "محتوایی · نیازمند بررسی"}
          </span>
          <Link
            to="/p/$projectId/recommendations"
            params={{ projectId }}
            hash="seo-proposals"
            className="btn btn-soft btn-primary min-h-11 w-full sm:w-auto"
          >
            بررسی و تصمیم
          </Link>
        </div>
      </div>
    </details>
  );
}
