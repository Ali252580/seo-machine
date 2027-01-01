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
) {
  const code = b.text.match(
    /^(?:B[1-9]\d?)(?:\s|[:·])|(?:^|\s)\[(?:c|L)\d+\]/mu,
  );
  if (code)
    flag(b.id, code[0], "code", "شناسهٔ داخلی بخش را از متن حذف کنید.", true);
  if (!fa) return;
  const foreign = b.text.match(
    /(?:[a-z]{1,}(?:[’'-][a-z]+)?[ ,]+){5,}[a-z]+|[«“"](?:[a-z]+[ ,]+){2,}[a-z]+[»”"]/i,
  );
  if (foreign)
    flag(
      b.id,
      foreign[0],
      "language",
      "نقل‌قول غیرفارسی را به زبان خودتان و به فارسی بنویسید. منبع در بخش شواهد می‌ماند.",
      true,
    );
  const note = b.text.match(
    /در شواهد موجود|در منبع آمده|منبع (?:دیگر )?می‌گوید|پایهٔ این گزارش از|در منابع با/,
  );
  if (note)
    flag(
      b.id,
      note[0],
      "editorial",
      "به‌جای شرح فرایند تحقیق، پاسخ را مستقیم بنویسید.",
    );
}
