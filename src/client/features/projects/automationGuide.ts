import { quote, defaultPolicy } from "@/shared/automationPolicy";
import type { AutomaticSkill, SkillRun } from "@/shared/automaticSkills";

export const tasks = {
  "seo-project-setup": [
    "شناخت سایت",
    "سرچ کنسول را بررسی می‌کند و تا ۱۵ صفحهٔ مهم جدید به شناخت‌نامه اضافه می‌کند.",
  ],
  "seo-coach": [
    "افت کلیک و رتبه",
    "عملکرد صفحات را با ۲۸ روز قبل مقایسه می‌کند و اولویت بهبود می‌دهد.",
  ],
  "seo-audit": [
    "مشکلات فنی",
    "آخرین خزش و نمونه‌ای از صفحات زنده را رایگان بررسی می‌کند.",
  ],
  "competitive-landscape": [
    "پیدا کردن رقبا",
    "در وب دنبال کسب‌وکارهای مشابه می‌گردد و نشانی آن‌ها را پیشنهاد می‌دهد.",
  ],
  "competitor-analysis": [
    "مقایسه با رقبا",
    "تا سه رقیب ثبت‌شده را مقایسه می‌کند. اگر رقیبی ثبت نشده باشد، از پیشنهادهای ۳۰ روز اخیر استفاده می‌کند.",
  ],
  "keyword-research": [
    "انتخاب موضوع مقاله",
    "موضوعی متناسب با سایت پیشنهاد می‌دهد و صفحات مشابه را بررسی می‌کند.",
  ],
  "keyword-clustering": [
    "گروه‌بندی کلمات",
    "عبارت‌ها و صفحات سرچ کنسول را همراه کلمات ذخیره‌شده بر اساس هدف جست‌وجو گروه‌بندی می‌کند.",
  ],
  "link-prospecting": [
    "فرصت‌های لینک‌سازی",
    "صفحه‌های مرتبط برای معرفی کسب‌وکار یا همکاری محتوایی را جست‌وجو می‌کند.",
  ],
  "local-seo": [
    "جست‌وجوی محلی",
    "محدودهٔ خدمات، راه تماس و نشانه‌های محلی صفحات سایت را بررسی می‌کند. رتبهٔ نقشه جداست.",
  ],
} as const satisfies Record<AutomaticSkill, readonly [string, string]>;

export const groups = [
  {
    title: "وضعیت سایت",
    skills: ["seo-project-setup", "seo-coach", "seo-audit"],
  },
  { title: "رقبا", skills: ["competitive-landscape", "competitor-analysis"] },
  {
    title: "محتوا و رشد",
    skills: [
      "keyword-research",
      "keyword-clustering",
      "link-prospecting",
      "local-seo",
    ],
  },
] as const;
export const statuses = {
  reviewed: "بررسی شد",
  partial: "بررسی ناقص",
  needs_input: "نیاز به اطلاعات",
  error: "اجرا نشد",
};
export function guide(runs: SkillRun[]) {
  const byName = new Map(runs.map((r) => [r.name, r]));
  const order = groups.flatMap((g) => [...g.skills]);
  const next = order.find((name) => byName.get(name)?.status !== "reviewed");
  const latest = runs.reduce<SkillRun | undefined>(
    (best, r) => (!best || r.updatedAt > best.updatedAt ? r : best),
    undefined,
  );
  return {
    next,
    latest,
    complete: runs.filter((r) => r.status === "reviewed").length,
  };
}

export function runMessage(
  name: AutomaticSkill,
  balance: number | null | undefined,
  last?: number,
  policy = defaultPolicy,
  analyst = false,
) {
  if (name === "seo-coach" && !analyst)
    return "افت کلیک با دو دورهٔ نهایی سرچ کنسول و بدون مصرف اعتبار بررسی شود؟";
  if (name === "seo-audit")
    return "آخرین خزش و حداکثر سه صفحهٔ زنده بررسی می‌شود. اعتبار مصرف نمی‌شود و خزش تازه‌ای شروع نمی‌شود. اجرا شود؟";
  return [
    tasks[name][0],
    "موجودی سازمان · " +
      (balance == null ? "نامشخص" : balance.toLocaleString("fa") + " اعتبار"),
    last !== undefined
      ? "هزینهٔ اجرای قبل · " + last.toLocaleString("fa") + " اعتبار"
      : "هزینهٔ قبلی ثبت نشده است.",
    policy.mode === "enforce"
      ? "بازهٔ مجاز این اجرا · ۰ تا " +
        quote(name, policy).high?.toLocaleString("fa") +
        " اعتبار. ماندهٔ مصرف‌نشده پس از تسویه آزاد می‌شود."
      : "حالت مشاهده · سقف مستقل این اجرا تصویب نشده است. هزینهٔ قبلی تخمین قطعی نیست.",
    name === "keyword-clustering"
      ? "گروه‌های جدید به نقشهٔ پیلار و کلاستر اضافه می‌شوند. گروه‌های قبلی دست‌نخورده می‌مانند. اجرا شود؟"
      : "اجرا شود؟",
  ].join("\n");
}
