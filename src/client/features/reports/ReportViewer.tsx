import { useState } from "react";
import { GradientText, Squares } from "../../../../web/src/react-bits";
import { REPORT_IFRAME_SANDBOX } from "@/shared/report-sandbox";

/**
 * The only place the app renders model-written HTML, in the app and on the
 * public share page. Everything that keeps it safe is the `sandbox` attribute
 * plus the CSP the document response sets; the token list is shared with that
 * header so a link behaves the same framed and top-level, and
 * `allow-same-origin` is never added.
 *
 * The server renders built-in snapshots, leaving other documents intact.
 * The only injection is the print script on `?print=1`, which this viewer
 * never requests.
 */
export function ReportViewer({
  src,
  title,
  className,
}: {
  src: string;
  title: string;
  className?: string;
}) {
  const [loaded, setLoaded] = useState<string>();
  return (
    <div className="relative w-full h-full flex flex-col min-h-0 flex-1">
      {src.startsWith("/r/") && loaded !== src && (
        <div
          role="status"
          className="absolute inset-0 z-10 pointer-events-none isolate overflow-hidden rounded-xl bg-base-100 grid place-content-center text-center"
        >
          <Squares />
          <div
            className="mx-auto flex h-11 gap-1 items-end mb-3"
            aria-hidden="true"
          >
            {[14, 27, 19, 35, 28].map((height, i) => (
              <span
                key={height}
                className="w-2 rounded-full bg-primary/70 motion-safe:animate-pulse"
                style={{ height, animationDelay: i * 120 + "ms" }}
              />
            ))}
          </div>
          <strong>
            <GradientText>در حال آماده‌سازی گزارش…</GradientText>
          </strong>
        </div>
      )}
      <iframe
        onLoad={() => setLoaded(src)}
        src={src}
        sandbox={REPORT_IFRAME_SANDBOX}
        referrerPolicy="no-referrer"
        title={title}
        className={
          className ??
          "h-full w-full rounded-lg border border-base-300 bg-base-100"
        }
      />
    </div>
  );
}
