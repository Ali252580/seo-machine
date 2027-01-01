// Mechanical repairs only. Ambiguous edits require an independent review.
export function polishLine(value: string, fa: boolean) {
  if (!fa || /https?:\/\/|[<>]/i.test(value)) return value.trim();
  return value
    .trim()
    .replaceAll("ي", "ی")
    .replaceAll("ك", "ک")
    .replace(
      /(^|[\s،؛(«])(ن?می) +(?=شو|کن|توان|خواه|ده|گیر|آی|مان|بین|رس|رود|ریز|چک|ساز|خورد|گذر)/gu,
      "$1$2‌",
    )
    .replace(/ +([،؛؟])/gu, "$1")
    .replace(/ {2,}/gu, " ");
}
export function shorterParagraphs(line: string) {
  if (
    line.includes("|") ||
    /[«»"“”]/.test(line) ||
    line.split(/\s+/).length <= 60
  )
    return [line];
  const groups: string[] = [];
  for (const sentence of line.split(/(?<=[؟.!?])\s+(?=\p{L})/u)) {
    const previous = groups.at(-1);
    if (previous && (previous + " " + sentence).split(/\s+/).length <= 55)
      groups[groups.length - 1] = previous + " " + sentence;
    else groups.push(sentence);
  }
  return groups;
}
export function proseIssue(value: string, fa: boolean) {
  if (/^\s*B[1-9]\d?(?:\s|[:·])|(?:^|\s)\[(?:c|L)\d+\]/mu.test(value))
    return "code";
  if (/\[[^\]\n]{1,55}[/|][^\]\n]{1,55}\]/u.test(value)) return "blank";
  if (!fa) return;
  if (
    /(?:[a-z]+(?:[’'-][a-z]+)?[ ,]+){5,}[a-z]+|[«“"](?:[a-z]+[ ,]+){2,}[a-z]+[»”"]/i.test(
      value,
    )
  )
    return "language";
  if (
    /در شواهد موجود|در منبع آمده|منبع (?:دیگر )?می‌گوید|پایهٔ این گزارش از|در منابع با|با شواهد منبع|منبع همین|طبق گزیده/.test(
      value,
    )
  )
    return "editorial";
}
export const proseAdvice = {
  code: "شناسهٔ داخلی بخش را حذف کنید.",
  blank: "مثال را بدون جای خالی یا انتخاب‌های داخل کروشه کامل کنید.",
  language: "عبارت غیرفارسی را با حفظ معنی به فارسی روان بازنویسی کنید.",
  editorial: "شرح فرایند تحقیق را با پاسخ مستقیم جایگزین کنید.",
};
export function usableTable(text: string) {
  const rows = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.startsWith("|"));
  if (rows.length < 3) return false;
  const width = rows[0].split("|").length;
  return (
    width >= 5 &&
    rows.every(
      (row) =>
        row.endsWith("|") &&
        row.split("|").length === width &&
        row
          .split("|")
          .slice(1, -1)
          .every((c) => c.trim().length > 0),
    )
  );
}
