import { z } from "zod";
export const patterns = {
  troubleshoot: [
    "عیب‌یابی",
    "نشانهٔ عادی یا مشکل؟",
    "محل بروز مشکل",
    "زمان مراجعه به متخصص",
    "What is unusual?",
    "Where the problem occurs",
    "When to get help",
  ],
  how_to: [
    "آموزش",
    "پیش‌نیازها و ایمنی",
    "مراحل انجام کار",
    "کنترل نتیجه و شرایط توقف",
    "Prerequisites and safety",
    "Steps",
    "Verify the result and know when to stop",
  ],
  explain: [
    "تعریف",
    "سازوکار",
    "کاربردها و محدودیت‌ها",
    "معیارهای انتخاب",
    "How it works",
    "Uses and limitations",
    "When to choose it",
  ],
  compare: [
    "مقایسه",
    "معیارهای مشترک",
    "مزیت و محدودیت هر گزینه",
    "انتخاب در شرایط متفاوت",
    "Comparable criteria",
    "Trade-offs",
    "Which fits your situation?",
  ],
  list: [
    "چک‌لیست",
    "موارد قابل بررسی",
    "نشانه‌های توقف",
    "قدم بعدی",
    "What to check",
    "When to stop",
    "Next steps",
  ],
  service: [
    "خدمت",
    "دامنهٔ خدمت",
    "روند انجام کار",
    "روش ثبت درخواست",
    "Service scope",
    "What to expect",
    "Requesting service",
  ],
  pillar: [
    "راهنمای موضوع",
    "مفاهیم اصلی",
    "کاربردهای عملی",
    "مسیر مطالعهٔ بیشتر",
    "Core concepts",
    "Practical uses",
    "Further reading",
  ],
  refresh: [
    "به‌روزرسانی",
    "پاسخ فعلی",
    "نکات جاافتاده",
    "تغییرات مستند",
    "Current answer",
    "Unanswered questions",
    "Verified updates",
  ],
} as const;
export const intent = z.enum([
  "troubleshoot",
  "how_to",
  "explain",
  "compare",
  "list",
  "service",
  "pillar",
  "refresh",
]);
export type Intent = z.infer<typeof intent>;
export function inferIntent(q: string): Intent {
  for (const [kind, re] of [
    ["compare", /مقایسه| یا |تفاوت|\b(vs|compare|versus)\b/i],
    ["troubleshoot", /علت|چرا|نشتی|چکه|عیب|خرابی|why |leak|troubleshoot/i],
    ["list", /چک.لیست|فهرست|checklist/i],
    ["how_to", /چگونه|آموزش|مراحل|how to/i],
    ["service", /درخواست|سفارش|خدمات|service/i],
  ] as const)
    if (re.test(q)) return kind;
  return "explain";
}
const label = z
  .string()
  .trim()
  .min(1)
  .max(180)
  .regex(/^[^<>\r\n]+$/);
export const proof = z.strictObject({
  at: z.iso.datetime(),
  signature: z.string().regex(/^[a-f0-9]{64}$/),
});
export const publicUrl = z
  .string()
  .url()
  .max(2048)
  .refine((v) => {
    if (!URL.canParse(v)) return false;
    const u = new URL(v);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.search &&
      !u.hash &&
      u.hostname.includes(".") &&
      !/[\s<>"']/.test(v)
    );
  });
export const reference = z.strictObject({
  url: publicUrl,
  note: z
    .string()
    .trim()
    .min(25)
    .max(480)
    .regex(/^[^\r\n]+$/),
  title: label.optional(),
  language: z.string().max(30).optional(),
  proof: proof.optional(),
  scope: label.optional(),
});
export const outlineItem = z.strictObject({
  id: z.string().regex(/^B[1-9]\d?$/),
  heading: label,
  level: z.union([z.literal(2), z.literal(3)]),
  goal: label,
  format: z.enum(["paragraph", "checklist", "steps", "table"]),
  locked: z.boolean(),
  claimIds: z.array(z.string().regex(/^c[1-8]$/)).max(8),
});
export const planSchema = z
  .strictObject({
    intent,
    locale: z.string().regex(/^[a-z]{2,3}(-[a-zA-Z]{2,4})?$/),
    action: z.enum(["new", "refresh", "merge_review", "needs_input"]),
    question: label,
    audience: label,
    value: z.string().trim().min(10).max(400),
    outline: z.array(outlineItem).max(14),
    demand: z.array(label).max(8),
    results: z.array(label).max(8).optional(),
    voice: z.array(z.string().trim().min(30).max(500)).max(5),
    links: z
      .array(z.strictObject({ url: publicUrl, title: label, proof }))
      .max(8),
    revision: z.string().max(100),
    approved: z.literal(true),
  })
  .refine((p) => p.voice.length === 0 || new Set(p.voice).size >= 3)
  .refine(
    (p) =>
      p.outline[0]?.level !== 3 &&
      new Set(p.outline.map((r) => r.heading.trim().toLowerCase())).size ===
        p.outline.length &&
      new Set(p.outline.map((r) => r.id)).size === p.outline.length &&
      !p.outline.some((r) => r.id === "B1"),
  );
export type Plan = z.infer<typeof planSchema>;
export function suggestedOutline(
  kind: Intent,
  locale: string,
  topic: string,
): Plan["outline"] {
  const fa = locale.startsWith("fa"),
    start = fa ? 1 : 4;
  const name = topic
    .replace(/^(علت|چرا|چگونه|آموزش|مقایسه|how to|why)\s+/i, "")
    .replace(/( چیست)?[?؟]+$/, "")
    .trim()
    .slice(0, 60);
  const items = patterns[kind].slice(start, start + 3);
  if (
    fa &&
    kind === "troubleshoot" &&
    /رادیاتور/.test(topic) &&
    /آب|چکه|نشت/.test(topic)
  )
    return [
      "چه زمانی چکهٔ آب طبیعی نیست؟",
      "آب از کدام قسمت رادیاتور خارج می‌شود؟",
      "افت فشار پس از هواگیری",
      "چه زمانی از متخصص کمک بگیریم؟",
    ].map((heading, i) => ({
      id: "B" + (i + 2),
      heading,
      level: 2,
      goal: heading,
      format: "paragraph",
      locked: false,
      claimIds: [],
    }));
  return items.map((h, i) => ({
    id: "B" + (i + 2),
    heading:
      i === 0 && name ? (fa ? h + " دربارهٔ " + name : h + " — " + name) : h,
    level: 2,
    goal: h,
    format:
      kind === "list" && !i
        ? "checklist"
        : kind === "how_to" && i === 1
          ? "steps"
          : kind === "compare" && !i
            ? "table"
            : "paragraph",
    locked: false,
    claimIds: [],
  }));
}

export function cleanHeading(s: string) {
  return s
    .replace(
      /^(?:در دنیای امروز[،, ]*|همه چیز (?:درباره|در مورد)|هر آنچه باید (?:درباره|در مورد)|از سیر تا پیاز|بررسی جامع|راهنمای جامع و کامل|راهنمای کامل|نگاهی به|آشنایی با|بررسی تخصصی|معرفی جامع)\s*/u,
      "",
    )
    .replace(
      /\s+(?:مهم و کلیدی|کاربردی و نوین|جامع و کامل|که باید بدانید|بدانید|به زبان ساده)[؟!]*$/u,
      "",
    )
    .replace(/می (شود|کند|کنیم)/gu, "می‌$1")
    .trim();
}
export function titles(
  q: string,
  current: string,
  kind: Intent,
  locale: string,
) {
  const clean = cleanHeading(q) || q;
  const fa = locale.startsWith("fa"),
    base = clean
      .replace(/^(چرا|علت|چگونه|مقایسه|how to|why)\s+/i, "")
      .replace(/(?: چیست)?[؟?]+$/, "");
  const [first, last] = fa
    ? patterns[kind].slice(1, 4).filter((_, i) => i !== 1)
    : patterns[kind].slice(4, 7).filter((_, i) => i !== 1);
  const options = fa
    ? {
        troubleshoot: [
          "علت " + base + " چیست؟",
          base + " و نشانه‌های نیاز به بررسی",
          base + "؛ چه زمانی از متخصص کمک بگیریم؟",
        ],
        compare: [
          base + "؛ کدام گزینه مناسب‌تر است؟",
          "مقایسهٔ " + base + " بر اساس نیاز",
          "مزایا و محدودیت‌های " + base,
        ],
        explain: [
          base + " چیست؟",
          base + " چگونه کار می‌کند؟",
          "کاربردها و محدودیت‌های " + base,
        ],
        how_to: [
          "مراحل " + base,
          "پیش از " + base + " چه چیزهایی را بررسی کنیم؟",
          "روش " + base + " و بررسی نتیجه",
        ],
        service: [base, "درخواست " + base, "روند " + base],
        list: [
          "چک‌لیست " + base,
          "پیش از " + base + " چه چیزهایی را بررسی کنیم؟",
          "موارد ضروری برای " + base,
        ],
        pillar: [
          "راهنمای " + base,
          base + " از اصول تا کاربرد",
          "پرسش‌های اصلی دربارهٔ " + base,
        ],
        refresh: [current, clean, "نکات تازه دربارهٔ " + base],
      }[kind]
    : [clean, base + " — " + first, base + " — " + last];
  return [
    ...new Set(
      [...options, cleanHeading(current), clean, base + " · " + last].filter(
        (v) => v.length >= 5 && v.length <= 160,
      ),
    ),
  ].slice(0, 3);
}
export function voiceStyle(samples: string[]) {
  if (samples.length < 3 || samples.length > 5 || new Set(samples).size < 3)
    return;
  const rows = samples
    .join("\n")
    .split(/[.!؟?\n]/)
    .filter((x) => x.trim());
  if (!rows.length) return;
  return {
    averageWords: Math.round(
      rows.reduce((s, x) => s + x.trim().split(/\s+/).length, 0) / rows.length,
    ),
    direct: /شما|کنید|your\b|you\b/i.test(samples.join(" ")),
    usesQuestions: samples.some((x) => /[؟?]/.test(x)),
    samples: samples.length,
  };
}
export function reviewGate(
  verdict: string,
  edited: boolean,
  limited: boolean,
  expertRequired: boolean,
) {
  if (verdict === "block") return "blocked";
  if (expertRequired) return "expert_review";
  if (edited || limited || verdict !== "pass") return "needs_revision";
  return "human_review";
}
