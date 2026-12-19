import { useState } from "react";
import { previewGroup } from "@/shared/contentClusterChanges";
import type { ContentCluster } from "@/shared/contentClusters";

export function ClusterGroupImport({
  domain,
  clusters,
  disabled,
  onSave,
}: {
  domain: string;
  clusters: ContentCluster[];
  disabled: boolean;
  onSave: (group: ContentCluster) => void;
}) {
  const [file, setFile] = useState("");
  const [problem, setProblem] = useState("");
  const preview = file ? previewGroup(file, domain, clusters) : null;
  const group = preview?.group;
  return (
    <div className="space-y-2">
      <label
        className={"btn btn-sm btn-outline" + (disabled ? " btn-disabled" : "")}
      >
        ورود گروه آماده
        <input
          type="file"
          accept=".json,application/json"
          className="sr-only"
          disabled={disabled}
          onChange={async (event) => {
            const chosen = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!chosen) return;
            setFile("");
            setProblem("");
            if (chosen.size > 512000) {
              setProblem("حجم فایل باید کمتر از ۵۰۰ کیلوبایت باشد.");
              return;
            }
            try {
              const text = await chosen.text();
              if (!text.trim()) setProblem("فایل خالی است.");
              else setFile(text);
            } catch {
              setProblem("خواندن فایل ممکن نشد.");
            }
          }}
        />
      </label>
      {(problem || preview?.error) && (
        <p role="alert" className="text-sm text-error">
          {problem || preview?.error}
        </p>
      )}
      {group && (
        <section className="w-full rounded-xl border border-base-300 p-4 text-sm space-y-3">
          <h3 className="font-bold">پیش‌نمایش گروه «{group.pillar.title}»</h3>
          <ul>
            {[group.pillar, ...group.pages].map((p, i) => (
              <li className="py-1" key={p.url}>
                {i === 0 ? "پیلار" : "پشتیبان"} ·{" "}
                <a
                  href={p.url}
                  className="link link-primary"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {p.title}
                </a>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={disabled}
            onClick={() => {
              onSave(group);
              setFile("");
            }}
          >
            تأیید و ذخیرهٔ گروه
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setFile("")}
          >
            انصراف
          </button>
        </section>
      )}
    </div>
  );
}
