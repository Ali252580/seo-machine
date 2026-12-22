import { normalizeTopicText } from "./contentClusters";
import { topicKey } from "./keywordStrategy";

export function definitionQuery(text: string) {
  return /(?:^| )(?:چیست|چیه|یعنی چی|به چه معناست)(?: |$)|^(?:معنی|تعریف|what is) /u.test(
    normalizeTopicText(text),
  );
}

export function asksForComparison(text: string) {
  return /(?:^| )(?:تفاوت(?:ی|ها|های|شان|شون|ش)?|فرق(?:ی|شان|شون|ش)?|مقایسه|تمایز|در برابر|کدام بهتر|یا .+ بهتر|vs|versus|compare|comparison|differences?|differ)(?: |$)/u.test(
    normalizeTopicText(text),
  );
}

export function subjectKey(text: string, synonyms: readonly string[] = []) {
  const key = topicKey(normalizeTopicText(text));
  if (synonyms.length < 2) return key;
  let value = " " + key + " ";
  for (const alias of synonyms.slice(1))
    value = value.replaceAll(" " + alias + " ", " " + synonyms[0] + " ");
  return value.trim();
}

export function offTopicComparison(
  keyword: string,
  proposal: string,
  synonyms: readonly string[] = [],
  explicit = false,
) {
  const value = " " + normalizeTopicText(proposal) + " ";
  const compares = asksForComparison(proposal);
  if (compares && !explicit && !asksForComparison(keyword)) return true;
  if (synonyms.length < 2) return false;
  const mentioned = synonyms.filter((term) => value.includes(" " + term + " "));
  return (
    mentioned.length > 1 &&
    (compares ||
      mentioned.some((a) =>
        mentioned.some(
          (b) => a !== b && value.includes(" " + a + " یا " + b + " "),
        ),
      ))
  );
}

export function focusInstruction(
  keyword: string,
  synonyms: readonly string[] = [],
  explicit = false,
) {
  return [
    synonyms.length > 1 &&
      "در این پروژه «" +
        synonyms.join("» و «") +
        "» هم‌معنا هستند. آن‌ها را دو گزینهٔ جدا معرفی نکن.",
    !explicit &&
      !asksForComparison(keyword) &&
      "پاسخ را به هدف همین جست‌وجو محدود کن. از کنار هم آمدن دو موضوع در منابع یا پیشنهادهای گوگل، مقایسه نساز.",
    definitionQuery(keyword) &&
      !explicit &&
      !asksForComparison(keyword) &&
      "ابتدا تعریف ساده را بگو. کاربرد، اجزای اصلی، سازوکار و محدودیت‌ها را با شواهد مرتبط توضیح بده. مثال فرعی نباید محور مقاله شود. موضوع‌های مجاور را کنار بگذار.",
  ]
    .filter(Boolean)
    .join(" ");
}
