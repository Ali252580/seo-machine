import { TriangleAlert } from "lucide-react";
import { speedHref } from "@/shared/speed/model";
import {
  caveat,
  rowLabel,
  speedTitle,
  type SlowSummary,
} from "@/shared/speed/summary";
import { address } from "./format";
export function SlowReport({
  summary: s,
  projectId,
}: {
  summary?: SlowSummary | null;
  projectId: string;
}) {
  if (!s) return null;
  return (
    <details className="sp-box sp-slow">
      <summary>
        <span>
          <TriangleAlert aria-hidden size={18} />
          {speedTitle}
        </span>
        <small>{s.headline}</small>
      </summary>
      <p>{s.quality}</p>
      {s.readings.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {s.weekly && <p>{s.weekly}</p>}
      <p className="sp-muted">{caveat}</p>
      {s.rows.map((item) => (
        <article
          className="sp-note"
          key={item.shot + item.detail}
          data-level={item.state}
        >
          <strong>{rowLabel(item)}</strong>
          <p>{item.detail}</p>
          <bdi dir="ltr" title={address(item.url)} className="block truncate">
            {address(item.url)}
          </bdi>
          <div className="sp-flex">
            <a
              className="sp-link"
              href={speedHref(projectId, item.page, item.device, item.shot)}
            >
              مشاهدهٔ شاهد
            </a>
            {item.confirmation && (
              <a
                className="sp-link"
                href={speedHref(
                  projectId,
                  item.page,
                  item.device,
                  item.confirmation,
                )}
              >
                تست تأییدی
              </a>
            )}
          </div>
        </article>
      ))}
      <div className="sp-flex">
        <a
          className="btn btn-outline"
          href={"/p/" + encodeURIComponent(projectId) + "/reports#final-seo"}
        >
          گزارش نهایی سئو
        </a>
        <a
          className="sp-link"
          href={
            "/p/" +
            encodeURIComponent(projectId) +
            "/recommendations#seo-skill-results"
          }
        >
          اقدام‌های امروز
        </a>
      </div>
    </details>
  );
}
