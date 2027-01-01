import { z } from "zod";
export const automatic = z.enum(["auto", "on", "off"]);
export const researchCap = 0.08;
export const articleOptions = z.object({
  research: z.enum(["deep", "standard", "limited"]).default("deep"),
  scope: z.string().max(280).default(""),
  excluded: z.string().max(280).default(""),
  preferred: z.string().max(220).default(""),
  avoided: z.string().max(220).default(""),
  type: z
    .enum([
      "auto",
      "troubleshoot",
      "how_to",
      "buy",
      "explain",
      "compare",
      "list",
      "service",
      "pillar",
      "refresh",
    ])
    .default("auto"),
  length: z
    .enum(["auto", "short", "standard", "long", "custom"])
    .default("auto"),
  min: z.number().int().min(180).max(4000).default(1500),
  max: z.number().int().min(180).max(4000).default(1500),
  language: z
    .string()
    .regex(/^(?:auto|[a-z]{2,3}(?:-[A-Za-z]{2,4})?)$/)
    .default("auto"),
  tone: z
    .enum(["natural", "formal", "friendly", "technical"])
    .default("natural"),
  audience: z.string().max(180).default(""),
  goal: z.string().max(240).default(""),
  faq: z.enum(["auto", "on", "off", "custom"]).default("auto"),
  faqCount: z.number().int().min(1).max(8).default(3),
  cta: z
    .enum(["auto", "contact", "consult", "buy", "read", "custom", "off"])
    .default("auto"),
  custom: z.string().trim().max(215).default(""),
  toc: automatic.default("auto"),
  table: automatic.default("auto"),
  images: automatic.default("auto"),
  links: automatic.default("auto"),
});
export type ArticleOptions = z.infer<typeof articleOptions>;
export const defaults = articleOptions.parse({});
export function optionsError(o: ArticleOptions) {
  if (o.length === "custom" && o.min > o.max)
    return "حد پایین تعداد واژه بیشتر از حد بالاست.";
  if (
    o.cta === "custom" &&
    (!o.custom.trim() ||
      /[<>\r\n]|https?:|www\.|[\d۰-۹٠-٩]{5}|@|(?:[\d۰-۹٠-٩][ ()+.-]*){7}/iu.test(
        o.custom,
      ))
  )
    return "برای دعوت به اقدام، متن کوتاه و بدون نشانی یا شماره تماس بنویسید.";
}
export function languageOf(plan?: {
  locale: string;
  settings?: ArticleOptions;
}) {
  const lang = plan?.settings?.language;
  return lang && lang !== "auto" ? lang : (plan?.locale ?? "fa");
}
export const typeLabels = {
  auto: "خودکار",
  how_to: "آموزشی",
  troubleshoot: "عیب‌یابی",
  buy: "راهنمای خرید",
  compare: "مقایسه",
  service: "معرفی خدمات",
  pillar: "مقالهٔ جامع",
  list: "چک‌لیست",
  explain: "توضیح مفهوم",
  refresh: "به‌روزرسانی",
};
