import { asksForComparison, definitionQuery } from "@/shared/articleFocus";
import { writingQuestions, type GoogleIdea } from "@/shared/googleContentIdeas";
import { writingProfiles, type WritingProfile } from "@/shared/writingProfiles";
export function fallbackOutline(
  keyword: string,
  profile: WritingProfile,
  ideas: GoogleIdea[] | undefined,
  targetPage: boolean,
  plan: {
    action: string;
    interest?: string;
    gap?: string;
    opportunity?: string;
    topics?: string[];
  },
) {
  const explain =
    definitionQuery(keyword) &&
    !asksForComparison(keyword) &&
    profile !== "comparison";
  return (
    explain
      ? [
          "پاسخ مستقیم و کوتاه به «" + keyword + "»",
          "کاربردها و اجزای اصلی و نحوهٔ عملکرد آن‌ها",
          "محدودیت‌ها و معیارهای انتخاب بر اساس شواهد",
          "در صورت وجود شواهد، یک نمونهٔ ملموس در متن بخش مرتبط",
          "آنچه مخاطب برای تصمیم بعدی باید بررسی کند",
        ]
      : [
          "پاسخ کوتاه به نیاز اصلی خواننده دربارهٔ " + keyword,
          ...writingProfiles[profile].outline,
          ...writingQuestions(ideas)
            .slice(0, 2)
            .map(
              (phrase) =>
                (targetPage ? "بررسی و تکمیل پاسخ به «" : "پاسخ به «") +
                phrase +
                "»",
            ),
          plan.interest ||
            "معیارهای تصمیم‌گیری را با اطلاعات تأییدشده توضیح بده",
          plan.gap ||
            plan.opportunity ||
            (plan.topics?.length
              ? "پوشش نکات مشترک با تحلیل مستقل دربارهٔ " +
                plan.topics.join("، ")
              : "روش اجرا، محدودیت‌ها و خطاهای رایج"),
          "اقدام بعدی مخاطب · " + plan.action,
        ]
  ).join("\n");
}
