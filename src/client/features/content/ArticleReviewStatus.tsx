import { BookOpenCheck, Info } from "lucide-react";
export function ArticleReviewStatus({
  review,
}: {
  review?: {
    status: "revised" | "unchanged" | "reverted" | "unavailable";
    changes: number;
  };
}) {
  if (!review) return null;
  const Icon =
    review.status === "revised" || review.status === "unchanged"
      ? BookOpenCheck
      : Info;
  const labels = {
    revised:
      "پس از بازبینی و مقایسه با نسخهٔ اول، " +
      review.changes.toLocaleString("fa-IR") +
      " ویرایش پذیرفته شد.",
    unchanged: "بازبینی خودکار ایراد مهمی پیدا نکرد. متن اولیه حفظ شد.",
    reverted: "پیشنهادهای ویرایش تأیید نشدند. متن اولیه حفظ شد.",
    unavailable:
      "بازبینی خودکار کامل نشد. متن اولیه را پیش از استفاده بررسی کنید.",
  };
  return (
    <p className="flex items-start gap-2 rounded-lg bg-base-200 p-2 leading-6">
      <Icon className="mt-1 size-4 shrink-0" aria-hidden="true" />
      <span>{labels[review.status]}</span>
    </p>
  );
}
