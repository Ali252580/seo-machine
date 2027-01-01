import { defaults, type ArticleOptions } from "./articleOptions";
import type { Plan } from "./editorial";
import type { Article } from "./liveWriting";
import { writingDepth } from "./writingProfiles";
import { countWords } from "./articleDraft";

export function articleGoals(
  kind: "page" | "post",
  intent: Plan["intent"],
  o = defaults,
) {
  const fallback = writingDepth[kind];
  const [minWords, maxWords] =
    o.length === "custom"
      ? [o.min, o.max]
      : o.length === "short"
        ? [500, 800]
        : o.length === "long"
          ? [2000, 3000]
          : o.length === "standard"
            ? [1200, 1800]
            : intent === "pillar"
              ? [2000, 3000]
              : [fallback.minWords, fallback.maxWords];
  const targetWords = Math.round(
    minWords +
      (maxWords - minWords) *
        (intent === "troubleshoot" || intent === "service" ? 0.32 : 0.5),
  );
  return { minWords, maxWords, targetWords };
}
export function faqLimit(o: ArticleOptions) {
  return o.faq === "off"
    ? [0, 0]
    : o.faq === "custom"
      ? [o.faqCount, o.faqCount]
      : o.faq === "auto" && o.length === "short"
        ? [3, 3]
        : [3, 6];
}
export function sectionBudget(
  rows: Plan["outline"],
  words: number,
  settings = defaults,
) {
  const weights = rows.map((r) =>
    r.format === "cta"
      ? 0.28
      : r.format === "faq"
        ? faqLimit(settings)[0] * 0.5
        : r.level === 2
          ? 2
          : 1,
  );
  const intro = Math.min(50, Math.ceil(words * 0.08));
  const total = weights.reduce((a, b) => a + b, 0);
  let left = words - intro;
  return {
    B1: intro,
    ...Object.fromEntries(
      rows.map((r, i) => {
        const share =
          i === rows.length - 1
            ? left
            : Math.round((weights[i] * (words - intro)) / total);
        left -= share;
        return [r.id, share];
      }),
    ),
  };
}
export function completeOutline(
  core: Plan["outline"],
  locale: string,
  o = defaults,
): Plan["outline"] {
  const fa = locale.startsWith("fa");
  const used = new Set(core.map((r) => r.id));
  function end(
    format: "faq" | "cta",
    heading: string,
    goal: string,
  ): Plan["outline"][number] {
    let i = 99;
    while (used.has("B" + i)) i--;
    const id = "B" + i;
    used.add(id);
    return { id, format, heading, goal, level: 2, claimIds: [], locked: false };
  }
  const asked = core.find(
    (item) =>
      item.format === "faq" ||
      /^(?:پرسش.های متداول|س[ؤو]الات متداول|FAQ|Frequently asked questions)$/iu.test(
        item.heading.trim(),
      ),
  );
  const action = core.find((item) => item.format === "cta");
  const rows = core
    .filter((r) => r !== asked && r !== action)
    .map((r) => ({ ...r }));
  if (o.table === "off")
    for (const row of rows)
      if (!row.locked && row.format === "table") row.format = "paragraph";
  if (o.table === "on" && !rows.some((r) => r.format === "table")) {
    const section = rows.find((r) => !r.locked && r.level === 2);
    if (section) section.format = "table";
  }
  if (
    o.faq !== "off" &&
    !(o.faq === "auto" && o.length === "custom" && o.max < 500 && !asked)
  ) {
    const faq = asked
      ? { ...asked }
      : end(
          "faq",
          fa ? "پرسش‌های متداول" : "Frequently asked questions",
          "Answer distinct reader questions based on demand and evidence",
        );
    rows.push({
      ...faq,
      format: "faq",
      level: 2,
      goal: fa
        ? [...new Set(faqLimit(o))].map(n).join(" تا ") + " پرسش و پاسخ متمایز"
        : [...new Set(faqLimit(o))].join("–") + " Q&A pairs",
    });
  }
  if (o.cta !== "off")
    rows.push(
      action ??
        end(
          "cta",
          fa ? "قدم بعدی" : "Next step",
          fa
            ? "یک اقدام مشخص و در دسترس پیشنهاد کنید. از ساختن پیشنهاد یا اطلاعات تماس خودداری کنید."
            : "Give one practical next step. No invented offer or contact details.",
        ),
    );
  return rows;
}
export function articleSize(draft: Article) {
  return countWords(
    draft.blocks.map((b) => b.text.replaceAll("|", " ")).join("\n"),
  );
}
export function faqReady(lines: string[], o = defaults) {
  const pairs = lines.slice(1);
  const unique = new Set(
    pairs.map((s) => s.replace(/[^\p{L}\p{N}]/gu, "").toLowerCase()),
  );
  const [min, max] = faqLimit(o);
  return (
    pairs.length >= min * 2 &&
    pairs.length <= max * 2 &&
    pairs.length % 2 === 0 &&
    unique.size === pairs.length &&
    pairs.every((s, i) =>
      i % 2 === 0
        ? /[?؟]$/.test(s) && countWords(s) >= 3
        : countWords(s) >= 6 && !/[?؟]$/.test(s),
    )
  );
}
export function actionReady(lines: string[], links: string[], custom?: string) {
  const [lead, step, label] = lines;
  return (
    links.length <= 1 &&
    lines.length === 2 + links.length &&
    countWords(lead) >= 2 &&
    countWords(lead) <= 14 &&
    (step === custom || countWords(step) >= 5) &&
    countWords(step) <= 45 &&
    (!label || (countWords(label) >= 2 && countWords(label) <= 7)) &&
    new Set(lines).size === lines.length &&
    !/^(?:دعوت به اقدام|گام بعدی|قدم بعدی|CTA|call to action)$|اینجا کلیک|بیشتر بخوانید|click here|همین حالا تماس بگیرید|^کلیک کنید$|^read more$/im.test(
      lines.join("\n"),
    )
  );
}
const n = (v: number) => v.toLocaleString("fa-IR");
export function checkStructure(
  draft: Article,
  plan: Plan,
  flag: (block: string, quote: string, rule: string, reason: string) => void,
) {
  if (!plan.kind) return;
  const size = articleSize(draft);
  const o = plan.settings ?? defaults;
  const { minWords, maxWords } = articleGoals(plan.kind, plan.intent, o);

  if (size < minWords || size > maxWords)
    flag(
      "title",
      draft.title,
      "word-count",
      n(size) +
        " واژه از بازهٔ " +
        n(minWords) +
        " تا " +
        n(maxWords) +
        " واژه. " +
        (size < minWords
          ? "جزئیات مستند، مثال و معیار تصمیم را کامل کنید."
          : "توضیحات تکراری را کوتاه کنید."),
    );
  for (const row of plan.outline) {
    const b = draft.blocks.find((item) => item.id === row.id);
    const lines =
      b?.text
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean) ?? [];
    if (row.format === "faq" && !faqReady(lines, o))
      flag(
        row.id,
        lines[0] ?? row.heading,
        "faq",
        (o.faq === "custom" ? n(o.faqCount) : faqLimit(o).map(n).join(" تا ")) +
          " پرسش متفاوت را با پاسخ کوتاه و مستند بیاورید.",
      );
    if (
      b &&
      ((o.links === "off" && b.links.length) ||
        (o.table === "off" && /^\|/m.test(b.text)))
    )
      flag(
        b.id,
        lines[0],
        "disabled",
        "جدول یا پیوند غیرفعال است. قالب طرح را رعایت کنید.",
      );
    if (
      row.format === "cta" &&
      (!b ||
        !actionReady(
          lines,
          b.links,
          o.cta === "custom" ? o.custom : undefined,
        ) ||
        (o.cta === "custom" && lines[1] !== o.custom))
    )
      flag(
        row.id,
        lines[0] ?? row.heading,
        "cta",
        "پایان متن به یک پیشنهاد مشخص متناسب با نیاز مخاطب و اقدام بعدی روشن نیاز دارد.",
      );
  }
}
