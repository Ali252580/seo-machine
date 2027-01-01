import type { Article } from "./liveWriting";

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("ي", "ی")
    .replaceAll("ك", "ک")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function checkVoice(
  d: Article,
  keyword: string,
  text: string,
  flag: (b: string, q: string, r: string, m: string) => void,
) {
  for (const block of d.blocks) {
    const opening = new Map<string, number>();
    for (const sentence of block.text.split(/[.!؟\n؛]+/u)) {
      const tokens = normalize(sentence).split(" ");
      if (tokens.length < 6) continue;
      const phrase = tokens.slice(0, 2).join(" ");
      const count = (opening.get(phrase) ?? 0) + 1;
      opening.set(phrase, count);
      if (count >= 3)
        flag(
          block.id,
          sentence.trim(),
          "anaphora",
          "چند جمله با «" +
            phrase +
            "» شروع شده‌اند. فاعل تکراری را حذف کنید یا پرسش مستقیم بنویسید.",
        );
    }
    for (const line of block.text.split("\n")) {
      if (/سلام/.test(line) && normalize(line).includes(normalize(keyword)))
        flag(
          block.id,
          line,
          "message",
          "عبارت سئو در پیام استعلام طبیعی نیست. فقط اطلاعاتی را بخواهید که به تصمیم کمک می‌کند.",
        );
    }
  }
  for (const word of normalize(d.meta).split(" ")) {
    if (
      word.length >= 4 &&
      text.split(word).length > 9 &&
      text.includes(word + " باید") &&
      !normalize(d.title).includes(word)
    )
      flag(
        "meta",
        d.meta,
        "persona",
        "نام شخصیت مثال جایی در شرح متا ندارد. فایدهٔ واقعی خواننده را بنویسید.",
      );
  }
}
