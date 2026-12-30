import { useState } from "react";
import { ChevronDown, Compass, LoaderCircle, RefreshCw } from "lucide-react";
import type { previewVisibility } from "@/serverFunctions/visibility";
import { formatPersianDate } from "@/shared/format";
import { PageLink } from "./Recognition";
import { secondaryAction } from "./actions";

const date = (v: string) =>
  formatPersianDate(v, { dateStyle: "medium", timeStyle: "short" });

export function AuditControls({
  projectId,
  preview,
  loading,
  busy,
  manage,
  selected,
  select,
  run,
  report,
}: {
  projectId: string;
  preview?: Awaited<ReturnType<typeof previewVisibility>>;
  loading: boolean;
  busy: boolean;
  manage: boolean;
  selected?: string;
  select: (id: string) => void;
  run: () => void;
  report: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const latest = preview?.latest,
    previous = preview?.previous ?? [];
  return (
    <section className="flex items-center flex-wrap gap-3 rounded-2xl border border-base-300 bg-base-100 p-4">
      {!report && !selected && !loading && preview && (
        <div className="basis-full">
          <h2 className="font-bold text-base">اطلاعات برند تأیید شد</h2>
          <p>
            {latest
              ? "اکنون بررسی کنید که نشان‌های برند در متن سایت پیدا می‌شوند یا خیر."
              : "برای بررسی نام برند و دسترسی خزنده‌ها، ابتدا ممیزی فنی را اجرا کنید."}
          </p>
        </div>
      )}
      {loading && <p>در حال دریافت نمونه…</p>}
      {preview?.status === "running" && <p>خزش فنی هنوز در حال اجراست.</p>}
      {preview?.status === "failed" && (
        <p>آخرین خزش ناموفق بود. نتیجهٔ جدیدی از آن ساخته نمی‌شود.</p>
      )}
      {latest && manage && (
        <button
          type="button"
          className="btn btn-primary min-h-11 gap-2 w-full sm:w-auto"
          disabled={busy}
          onClick={() => run()}
        >
          {busy ? (
            <LoaderCircle
              className="animate-spin motion-reduce:animate-none"
              size={17}
            />
          ) : (
            <RefreshCw size={17} />
          )}
          {busy
            ? "در حال بررسی…"
            : report
              ? "بررسی دوباره"
              : "بررسی آمادگی سایت"}
        </button>
      )}
      {!latest && preview && <p>خزش کامل برای این دامنه موجود نیست.</p>}
      <a
        className={secondaryAction + " w-full sm:w-auto"}
        href={"/p/" + encodeURIComponent(projectId) + "/audit"}
      >
        <Compass size={17} aria-hidden="true" />
        خزش تازه
      </a>

      {latest && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="visibility-crawl-pages"
          className={secondaryAction + " w-full sm:w-auto"}
          onClick={() => setExpanded((open) => !open)}
        >
          پیش‌نمایش {latest.urls.length.toLocaleString("fa-IR")} صفحه
          <ChevronDown
            size={17}
            aria-hidden="true"
            className={expanded ? "rotate-180" : ""}
          />
        </button>
      )}
      {previous.length > 0 && (
        <label className="flex flex-wrap gap-2 items-center min-w-0 w-full sm:w-auto sm:ms-auto">
          تاریخچهٔ ممیزی{" "}
          <select
            className="select min-h-11 w-full sm:w-auto max-w-full"
            value={selected}
            onChange={(e) => select(e.target.value)}
          >
            {previous.map((r) => (
              <option key={r.id} value={r.id}>
                {date(r.at)} · نسخهٔ {r.version.toLocaleString("fa-IR")}
              </option>
            ))}
          </select>
        </label>
      )}
      {latest && (
        <>
          <div className="basis-full flex flex-wrap gap-x-3 items-center text-xs text-base-content/70 leading-6">
            <span>آخرین خزش · {date(latest.at)}</span>
            {Date.now() - Date.parse(latest.at) > 7 * 86400000 && (
              <span className="bg-amber-100 text-amber-900 rounded-lg px-2">
                بیش از ۷ روز پیش
              </span>
            )}
            <span>
              بررسی با داده‌های خزش قبلی رایگان است. برای دیدن تغییرات سایت، خزش
              تازه بگیرید.
            </span>
          </div>
          <div
            id="visibility-crawl-pages"
            hidden={!expanded}
            className="basis-full min-w-0 max-h-80 overflow-y-auto border-t border-base-300 pt-2"
          >
            {latest.urls.map((url) => (
              <p key={url}>
                <PageLink url={url} />
              </p>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
