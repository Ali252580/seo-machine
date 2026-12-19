import {
  inIranGroup,
  iranFilters,
  type IranFilter,
} from "@/shared/iranKeywordResearch";
import type { KeywordResearchControllerState } from "./types";
const date = (day: string) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("fa-IR", {
    timeZone: "Asia/Tehran",
  });

export function IranKeywordFilters({
  controller,
}: {
  controller: Pick<
    KeywordResearchControllerState,
    | "hiddenVariants"
    | "includeVariants"
    | "setIncludeVariants"
    | "topic"
    | "setTopic"
    | "topics"
    | "group"
    | "setGroup"
    | "matches"
    | "sample"
    | "rows"
  >;
}) {
  const { group, setGroup, matches, sample, rows } = controller;
  const { topic, setTopic, topics } = controller;
  const hasStats = rows.some((row) => row.siteStats);
  const hasIdeas = rows.some(
    (row) =>
      row.fromGoogleAds || row.fromGoogleSuggest || row.fromGoogleRelated,
  );
  return (
    <section
      aria-label="تحقیق کلمات ایران"
      className="mb-3 rounded-xl border border-base-300 bg-base-100 p-3 text-sm space-y-2"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <strong>ایران</strong>
        <span className="text-xs leading-6 text-base-content/75">
          {sample
            ? (hasStats
                ? "عملکرد سایت در جست‌وجوی وب"
                : "عبارت مطابقی در داده‌های سایت پیدا نشد") +
              " · " +
              date(sample.start) +
              " تا " +
              date(sample.end)
            : "دادهٔ سرچ کنسول این سایت در دسترس نیست."}
        </span>
      </div>
      <div
        role="group"
        aria-label="گروه کلمات"
        className="flex flex-wrap gap-1.5"
      >
        {(Object.keys(iranFilters) as IranFilter[]).map((key) => {
          const count =
            matches.filter((row) => inIranGroup(row, key)).length -
            (key === "all" && !controller.includeVariants && group === "all"
              ? controller.hiddenVariants
              : 0);
          if (!count && key !== "all" && key !== group) return null;
          return (
            <button
              key={key}
              type="button"
              className={
                "btn btn-sm h-auto py-1.5 rounded-lg " +
                (group === key ? "btn-primary" : "btn-ghost bg-base-200")
              }
              aria-pressed={group === key}
              onClick={() => setGroup(key)}
            >
              {iranFilters[key]}{" "}
              <span className="font-normal tabular-nums">
                {count.toLocaleString("fa-IR")}
              </span>
            </button>
          );
        })}
      </div>
      {controller.hiddenVariants > 0 && (
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            className="checkbox checkbox-xs"
            checked={controller.includeVariants}
            onChange={(event) =>
              controller.setIncludeVariants(event.target.checked)
            }
          />
          نمایش {controller.hiddenVariants.toLocaleString("fa-IR")} پیشنهاد
          مشابه یا کم‌ارتباط
        </label>
      )}
      {topics.length > 0 && (
        <div className="flex items-center flex-wrap gap-2">
          <label className="flex flex-wrap items-center gap-2 text-xs">
            موضوع‌های پرتکرار
            <select
              className="select select-sm select-bordered max-w-48"
              value={topic.replace(/^-/, "")}
              onChange={(event) => setTopic(event.target.value)}
            >
              <option value="">همهٔ موضوع‌ها</option>
              {topics.map(([word, count]) => (
                <option key={word} value={word}>
                  {word} ({count.toLocaleString("fa-IR")})
                </option>
              ))}
            </select>
          </label>
          {topic && (
            <label className="inline-flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                className="checkbox checkbox-xs"
                checked={topic.startsWith("-")}
                onChange={(event) =>
                  setTopic(
                    (event.target.checked ? "-" : "") + topic.replace(/^-/, ""),
                  )
                }
              />
              حذف این موضوع از نتایج
            </label>
          )}
        </div>
      )}
      <p className="text-xs text-base-content/75 leading-5">
        {hasStats && "نمایش و کلیک فقط مربوط به همین سایت است. "}
        {rows.some((row) => row.searchVolume != null)
          ? "حجم ماهانه، تخمین گوگل ادز برای ایران است."
          : "برآورد معتبر حجم ماهانهٔ ایران دریافت نشد."}
        {!hasIdeas && " پیشنهاد تازه‌ای از گوگل دریافت نشد."}
      </p>
    </section>
  );
}
