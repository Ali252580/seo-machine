import { useState } from "react";
import { createRoot } from "react-dom/client";
import { garden } from "./articleExample";
import { ArticleSettings } from "../../src/client/features/content/ArticleSettings";
import { ArticleTextEditor } from "../../src/client/features/content/ArticleTextEditor";
import { articleGoals } from "../../src/shared/articleStructure";
import { inspectArticleDraft } from "../../src/shared/articleDraft";
import { toEditor } from "../../src/shared/liveWriting";
import { articleOptions } from "../../src/shared/articleOptions";

const { draft, plan } = garden();
function Preview() {
  const [settings, set] = useState(() =>
    articleOptions.parse(
      JSON.parse(localStorage.getItem("options") ?? "null") ?? plan.settings,
    ),
  );
  const [content, change] = useState(() => toEditor(draft, plan));
  const range = articleGoals("post", plan.intent, settings);
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4" dir="rtl">
      <h1 className="text-xl font-bold">{draft.title}</h1>
      <ArticleSettings
        settings={settings}
        onChange={(value) => {
          set(value);
          localStorage.setItem("options", JSON.stringify(value));
        }}
      />
      <ArticleTextEditor
        value={content}
        onChange={change}
        guidance={{
          keyword: "روف گاردن",
          profile: "مقایسه",
          brief: "",
          targetWords: range.minWords,
          maxWords: range.maxWords,
          structure: inspectArticleDraft(content),
          links: [],
          template: [],
        }}
      />
    </main>
  );
}
createRoot(document.getElementById("app")!).render(<Preview />);
