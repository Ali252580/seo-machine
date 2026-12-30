import { downloadText } from "./reportDownload";
import type { SkillRun } from "@/shared/automaticSkills";
import { evaluateRun } from "@/shared/automationHealth";
import { tasks } from "./automationGuide";
export function ReportTools({ run }: { run: SkillRun }) {
  const save = (type: "md" | "csv") => {
    const url = URL.createObjectURL(
      new Blob([downloadText(run, type)], {
        type: (type === "md" ? "text/markdown" : "text/csv") + ";charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = run.name + "-" + run.updatedAt.slice(0, 10) + "." + type;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const print = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    w.opener = null;
    const doc = w.document;
    doc.documentElement.dir = "rtl";
    doc.documentElement.lang = "fa";
    doc.title = tasks[run.name][0];
    const article = doc.createElement("article");
    article.style.cssText =
      "font:15px/2 Tahoma,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere";
    article.textContent = downloadText(run, "md").replace(/^## /gm, "");
    doc.body.appendChild(article);
    w.print();
  };
  return (
    <details className="rounded-xl border border-base-300 px-3 py-2 text-xs leading-6 [overflow-wrap:anywhere]">
      <summary className="cursor-pointer font-medium">
        شواهد و دریافت گزارش{" "}
        {evaluateRun(run).freshness === "stale" ? "· بایگانی" : ""}
      </summary>
      <p>
        نسخهٔ گزارش · <bdi>{run.runId ?? run.updatedAt}</bdi>
      </p>
      {run.observedAt && (
        <p>
          زمان داده · {new Date(run.observedAt).toLocaleDateString("fa-IR")}
        </p>
      )}
      {run.scope && (
        <p>
          شناسهٔ داده · <bdi>{run.scope.snapshotId}</bdi> · پوشش سطرهای مشترک{" "}
          {run.scope.coverage === null
            ? "نامشخص"
            : (100 * run.scope.coverage).toFixed(1) + "٪"}{" "}
          {run.scope.truncated ? "· محدودیت تعداد ردیف" : ""}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          className="btn btn-sm btn-outline min-h-11"
          onClick={() => save("md")}
        >
          Markdown
        </button>
        <button
          className="btn btn-sm btn-outline min-h-11"
          onClick={() => save("csv")}
        >
          CSV
        </button>
        <button className="btn btn-sm btn-outline min-h-11" onClick={print}>
          چاپ
        </button>
      </div>
    </details>
  );
}
