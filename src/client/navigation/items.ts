import { IRAN_LOCATION_CODE } from "@/shared/keyword-locations";
import {
  Bookmark,
  Bot,
  Brain,
  ClipboardCheck,
  FileText,
  Globe,
  Gauge,
  LayoutDashboard,
  Link2,
  MessageSquare,
  Search,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import { linkOptions } from "@tanstack/react-router";
import { GoogleGlyphMuted } from "@/client/features/gsc/GoogleGlyph";

const projectNavItems = [
  {
    to: "/p/$projectId/clusters" as const,
    label: "نقشهٔ پیلار و کلاستر",
    icon: Globe,
  },
  {
    to: "/p/$projectId/content" as const,
    label: "مقالات و صفحات خدمات",
    icon: FileText,
  },
  {
    to: "/p/$projectId" as const,
    label: "داشبورد",
    icon: LayoutDashboard,
    // Without exact matching, the index path is a prefix of every project
    // route and the Dashboard item would render active everywhere.
    activeOptions: { exact: true, includeSearch: false },
  },
  {
    to: "/p/$projectId/recommendations" as const,
    label: "خودکارسازی سئو",
    icon: Sparkles,
  },
  {
    to: "/p/$projectId/keywords" as const,
    label: "تحقیق کلمات کلیدی",
    icon: Search,
  },
  {
    to: "/p/$projectId/saved" as const,
    label: "کلمات ذخیره‌شده",
    icon: Bookmark,
  },
  {
    to: "/p/$projectId/rank-tracking" as const,
    label: "ردیابی رتبه",
    icon: TrendingUp,
  },
  {
    to: "/p/$projectId/live-rank" as const,
    label: "ردیابی رتبه زنده",
    icon: TrendingUp,
  },
  {
    to: "/p/$projectId/quick-wins" as const,
    label: "فرصت‌های رشد سریع",
    icon: Zap,
  },
  {
    to: "/p/$projectId/search-performance" as const,
    label: "تحلیل سرچ کنسول",
    icon: GoogleGlyphMuted,
  },
  {
    to: "/p/$projectId/domain" as const,
    label: "نمای کلی دامنه",
    icon: Globe,
  },
  {
    to: "/p/$projectId/backlinks" as const,
    label: "بک‌لینک‌ها",
    icon: Link2,
  },
  {
    to: "/p/$projectId/speed" as const,
    label: "سرعت سایت",
    icon: Gauge,
  },
  {
    to: "/p/$projectId/audit" as const,
    label: "ممیزی سایت",
    icon: ClipboardCheck,
  },
  {
    to: "/p/$projectId/ai-visibility" as const,
    label: "معرفی سایت به هوش مصنوعی",
    icon: Sparkles,
  },
  {
    to: "/p/$projectId/brand-lookup" as const,
    label: "بررسی برند",
    icon: Sparkles,
  },
  {
    to: "/p/$projectId/prompt-explorer" as const,
    label: "کاوش پرامپت",
    icon: MessageSquare,
  },
  {
    to: "/p/$projectId/reports" as const,
    label: "گزارش‌ها",
    icon: FileText,
  },
  {
    to: "/p/$projectId/context" as const,
    label: "شناخت‌نامهٔ پروژه",
    icon: Brain,
  },
  {
    to: "/p/$projectId/sam" as const,
    label: "دستیار سئو",
    icon: Bot,
  },
] as const;

// Project-independent entry for the built-in SAM skills and package guide.
const aiNavItem = linkOptions({
  to: "/ai" as const,
  label: "مهارت‌های هوشمند",
  icon: Bot,
});

// Shown on its own when no project is selected.
export const connectNavGroup = {
  label: "هوش مصنوعی",
  items: [aiNavItem],
};

function getProjectNavItems(projectId: string) {
  return linkOptions(
    projectNavItems.map((item) => ({
      ...item,
      params: { projectId },
      search: {},
    })),
  );
}

const synonyms: Record<string, string> = {
  context: "زمینه اطلاعات پروژه برند شناخت مخاطب هدف لحن brain",
  recommendations: "اقدام پیشنهاد فرصت خودکار اتوماسیون",
  content: "نوشتن تولید مقاله خدمات محتوا عنوان توضیحات متا تصویر alt CTA",
  keywords: "جستجو واژه تحقیق کلمه کلیدی",
  saved: "فهرست علاقه مندی ذخیره",
  clusters: "لینک داخلی پیلار کلاستر خوشه",
  "quick-wins": "رشد سریع سرچ کنسول فرصت کلیک بهینه سازی GSC",
  "search-performance":
    "گوگل تحلیل سرچ کنسول GSC کلیک نمایش regex نمای کلی دامنه",
  "live-rank": "جایگاه خودکار رتبه زنده گوگل live rank",
  "rank-tracking": "افت جایگاه رتبه رقبا موبایل دسکتاپ serp",
  domain: "ترافیک سایت دامنه رقیب",
  audit:
    "فنی تکنیکال موبایل کراول ایندکس اسکیما نقشه سایت canonical robots sitemap schema crawl https core web vitals",
  backlinks: "لینک خارجی رپورتاژ دامنه ارجاع",
  "brand-lookup": "اعتبار برند اشاره",
  reports: "گزارش ماهانه آمار آنالیتیکس GA4",
  sam: "عامل هوشمند چت گفتگو SAM",
  "prompt-explorer": "پرامپت دستور prompt",
  ai: "اسکیل مهارت skills",
};
export function menuTerms(item: { to: string; label: string } | string) {
  const path = typeof item === "string" ? item : item.to;
  if (path.endsWith("/speed"))
    return "سرعت عملکرد موبایل دسکتاپ lighthouse psi crux core web vitals lcp cls inp";

  return synonyms[path.split("/").pop() ?? ""] ?? "";
}
export function getProjectNavGroups(
  projectId: string,
  liveRankEnabled = false,
  visibility = false,
  marketCode: number = IRAN_LOCATION_CODE,
) {
  const all = getProjectNavItems(projectId);
  const byPath = (path: (typeof projectNavItems)[number]["to"]) =>
    all.find((i) => i.to === path)!;

  const groups = [
    {
      label: "پروژه و برنامه",
      items: [
        byPath("/p/$projectId"),
        byPath("/p/$projectId/context"),
        byPath("/p/$projectId/recommendations"),
        byPath("/p/$projectId/reports"),
      ],
    },
    {
      label: "کلمات و محتوا",
      items: [
        byPath("/p/$projectId/keywords"),
        byPath("/p/$projectId/saved"),
        byPath("/p/$projectId/clusters"),
        byPath("/p/$projectId/content"),
      ],
    },
    {
      label: "عملکرد و رقبا",
      items: [
        byPath("/p/$projectId/search-performance"),
        byPath("/p/$projectId/quick-wins"),
        byPath("/p/$projectId/rank-tracking"),
        ...(liveRankEnabled ? [byPath("/p/$projectId/live-rank")] : []),
        // The Iran overview duplicates the 28-day Search Console totals.
        ...(marketCode === IRAN_LOCATION_CODE
          ? []
          : [byPath("/p/$projectId/domain")]),
      ],
    },
    {
      label: "سلامت و اعتبار سایت",
      items: [
        byPath("/p/$projectId/audit"),
        byPath("/p/$projectId/speed"),
        byPath("/p/$projectId/backlinks"),

        byPath("/p/$projectId/brand-lookup"),
      ],
    },
    {
      label: "هوش مصنوعی",
      items: [
        ...(visibility ? [byPath("/p/$projectId/ai-visibility")] : []),
        byPath("/p/$projectId/sam"),
        byPath("/p/$projectId/prompt-explorer"),
        { ...aiNavItem, search: { projectId } },
      ],
    },
  ];
  type Item = (typeof groups)[number]["items"][number];
  return groups.map(({ label, items }): { label: string; items: Item[] } => ({
    label,
    items,
  }));
}

export const dataforseoHelpLinkOptions = linkOptions({
  to: "/help/dataforseo-api-key",
});
