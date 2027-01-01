import { proseAdvice, proseIssue, usableTable } from "./editorialText";
import type { Article } from "./liveWriting";
export function checkLanguage(
  b: Article["blocks"][number],
  fa: boolean,
  flag: (
    block: string,
    quote: string,
    rule: string,
    reason: string,
    hard?: boolean,
  ) => void,
  table = false,
) {
  if (table && !usableTable(b.text))
    flag(
      b.id,
      b.text.slice(0, 90),
      "table",
      "جدول را با نام گزینه‌ها و حداقل دو معیار مشترک کامل کنید.",
    );
  for (const line of b.text.split("\n")) {
    const issue = proseIssue(line, fa);
    if (issue)
      flag(b.id, line, issue, proseAdvice[issue], issue !== "editorial");
  }
}
