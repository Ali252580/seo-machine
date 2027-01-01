import { draftLabel, matchesDraft } from "./draftLabel";
import { useState } from "react";
import { Braces, ChevronDown } from "lucide-react";
import { formatPersianDate } from "@/shared/format";
import { graphFor, graphCode } from "@/shared/visibility/graph";
import type { DraftSet } from "@/server/features/visibility/pageDrafts";
import { PageLink } from "./Recognition";
const plugin = {
  yoast: "Yoast",
  rankmath: "Rank Math",
  saswp: "Schema & Structured Data",
  other: "JSON-LD",
};
function download(body: string, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([body], { type: "application/json;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function Draft({
  item,
  index,
  data,
}: {
  item: DraftSet["pages"][number];
  index: number;
  data: DraftSet;
}) {
  const code = graphCode(data, item);
  const [status, set] = useState("");
  const script = '<script type="application/ld+json">\n' + code + "\n</script>";
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      set("کپی شد");
    } catch {
      set("از پیش‌نمایش کد را انتخاب و کپی کنید.");
    }
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <PageLink url={item.url} />
        <bdi dir="ltr" className="font-semibold">
          {item.type}
        </bdi>
      </div>
      <p className="text-xs leading-6 text-base-content/75">
        {item.source === "live"
          ? "بررسی مستقیم"
          : item.source === "crawl"
            ? "خزش"
            : "اطلاعات تأییدشده"}
        {item.at && " · " + formatPersianDate(item.at)}
        {item.generator && " · " + plugin[item.generator]}
      </p>
      <p>
        {item.review && <strong>نیازمند بازبینی · </strong>}
        {item.note}
      </p>
      <details className="rounded-lg border border-base-300 px-3">
        <summary className="cursor-pointer py-3 font-semibold">
          مقایسهٔ اطلاعات فعلی با پیش‌نویس
        </summary>
        {[
          ["شناسهٔ برند", item.observed?.org, data.org["@id"]],
          ["شناسهٔ سایت", item.observed?.site, data.site["@id"]],
          ["شناسهٔ صفحه", item.observed?.page, item.pageId],
          ["نوع صفحه", item.observed?.type, item.type],
        ].map(([label, from, to]) => (
          <div
            key={label}
            className="border-t border-base-300 py-2 text-sm wrap-anywhere"
          >
            <strong>{label}</strong> ·{" "}
            {from === to ? "بدون تغییر" : "نیازمند تطبیق"}
            <p>
              مشاهده‌شده · <bdi>{from ?? "نامشخص"}</bdi>
            </p>
            {from !== to && (
              <p>
                پیشنهاد · <bdi>{to}</bdi>
              </p>
            )}
          </div>
        ))}
        <p className="pb-3 text-xs leading-6">
          فقط فیلدهای مشاهده‌شده مقایسه می‌شوند. ساختارهای معتبر محصول، خدمت یا
          مقاله را حفظ کنید. انتخاب گوگل یا مدل‌های هوش مصنوعی قابل تأیید نیست.
        </p>
      </details>
      {item.articleOnAbout && (
        <p>
          صفحهٔ «درباره ما» به شکل مقاله هم ثبت شده است. نوع صفحه را در تنظیمات
          افزونه بررسی کنید.
        </p>
      )}
      <p>
        {item.generator
          ? "گره‌های دارای شناسهٔ یکسان را در خروجی فعلی ادغام کنید. کد کامل افزونه را جایگزین نکنید."
          : "پیش از استفاده، وجود اسکیما در قالب یا افزونه را بررسی کنید."}
      </p>
      <details className="rounded-lg border border-base-300 px-3">
        <summary className="cursor-pointer font-semibold text-primary">
          نمایش کد JSON-LD
        </summary>
        <pre
          dir="ltr"
          className="max-h-80 overflow-auto whitespace-pre-wrap break-all text-start text-xs leading-6 select-text pb-3"
        >
          {script}
        </pre>
      </details>
      <div className="flex flex-wrap gap-2 *:grow sm:*:grow-0">
        <button
          type="button"
          className="btn btn-primary min-h-11"
          onClick={() => void copy(code)}
        >
          کپی JSON-LD
        </button>
        <button
          type="button"
          className="btn btn-outline min-h-11"
          onClick={() => void copy(script)}
        >
          کپی با تگ اسکریپت
        </button>
        <button
          type="button"
          className="btn btn-ghost min-h-11"
          onClick={() =>
            download(
              code,
              new URL(item.url).hostname +
                "-" +
                (index + 1) +
                "-" +
                item.type +
                ".json",
            )
          }
        >
          دانلود کد
        </button>
      </div>
      <span role="status">{status}</span>
    </div>
  );
}
export function SchemaDrafts({ items: data }: { items: DraftSet }) {
  const items = data.pages;
  const [query, search] = useState("");
  const visible = items.filter((r) => matchesDraft(r, query));
  const [open, toggle] = useState(false);
  const [url, pick] = useState("");
  const index = Math.max(
    0,
    items.indexOf(visible.find((r) => r.url === url) ?? visible[0]),
  );
  const item = items[index];
  if (!item) return null;
  return (
    <section
      className="space-y-2 rounded-2xl bg-base-100 border border-base-300 p-3 sm:p-4"
      aria-label="پیش‌نویس‌های اسکیما"
    >
      <h2>
        <button
          type="button"
          className="flex w-full items-center gap-2 text-start text-base font-bold min-h-11 cursor-pointer"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          <Braces size={19} aria-hidden className="text-primary shrink-0" />
          پیش‌نویس خودکار اسکیما
          <span className="ms-auto text-sm shrink-0">
            {items.length.toLocaleString("fa")} صفحه
          </span>
          <ChevronDown
            aria-hidden
            size={17}
            className={open ? "rotate-180" : ""}
          />
        </button>
      </h2>
      {open && (
        <>
          <p>
            این کدها از اطلاعات تأییدشدهٔ برند ساخته شده‌اند. چیزی روی سایت نصب
            نمی‌شود.
          </p>
          {items.length > 8 && (
            <input
              className="input w-full min-h-11"
              type="search"
              aria-label="جست‌وجوی صفحه برای اسکیما"
              placeholder="جست‌وجوی صفحه"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          )}
          {!visible.length ? (
            <p role="status">صفحه‌ای با این نام پیدا نشد.</p>
          ) : (
            <>
              <label className="block font-semibold">
                انتخاب صفحه
                <select
                  className="select w-full min-h-11 mt-1"
                  value={item.url}
                  onChange={(e) => pick(e.target.value)}
                >
                  {visible.map((r, i) => (
                    <option key={r.url} value={r.url}>
                      {(i + 1).toLocaleString("fa")} · {draftLabel(r)}
                    </option>
                  ))}
                </select>
              </label>
              <Draft
                data={data}
                item={item}
                index={index}
                key={item.url + item.at}
              />
            </>
          )}
          {items.length > 1 && (
            <button
              type="button"
              className="btn btn-ghost min-h-11 text-primary"
              onClick={() =>
                download(
                  JSON.stringify(
                    items.map((r) => ({
                      url: r.url,
                      type: r.type,
                      review: r.review,
                      note: r.note,
                      schema: graphFor(data, r),
                    })),
                    null,
                    2,
                  ),
                  new URL(item.url).hostname + "-schema-drafts.json",
                )
              }
            >
              دانلود مجموعهٔ پیش‌نویس‌ها
            </button>
          )}
        </>
      )}
    </section>
  );
}
