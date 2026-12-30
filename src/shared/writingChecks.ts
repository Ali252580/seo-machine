import type { Article, LiveInput, critique } from "./liveWriting";
import type { z } from "zod";
type Finding = z.infer<typeof critique>["findings"][number];
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("ي", "ی")
    .replaceAll("ك", "ک")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const grams = (s: string, n: number) => {
  const a = normalize(s).split(" ");
  return new Set(a.slice(n - 1).map((_, i) => a.slice(i, i + n).join(" ")));
};
export function writingChecks(
  d: Article,
  context: Pick<LiveInput, "keyword" | "brief" | "sources">,
) {
  const findings: Finding[] = [];
  const flag = (
    block: string,
    quote: string,
    rule: string,
    reason: string,
    hard = false,
  ) => {
    if (!findings.some((f) => f.block === block && f.rule === rule))
      findings.push({
        block,
        quote: quote.slice(0, 90),
        rule,
        reason,
        severity: hard ? "block" : "warn",
      });
  };
  const text = d.blocks.map((b) => b.text).join("\n");
  const comparison = /مقایسه|دو پیشنهاد|دو پیش.فاکتور/.test(
    d.title + " " + context.brief,
  );
  if (d.meta.trim().length < 110 || d.meta.length > 165)
    flag(
      "meta",
      d.meta,
      "meta",
      "متا باید در ۱۱۰ تا ۱۶۵ نویسه به مسئله و نتیجهٔ خواننده اشاره کند.",
    );
  if (!normalize(text).includes(normalize(context.keyword)))
    flag(
      "title",
      d.title,
      "keyword",
      "عبارت هدف در متن به شکل طبیعی نیامده است.",
    );
  if (!/آرامکس/.test(text))
    flag(
      "title",
      d.title,
      "brand",
      "ارتباط با پروژه را با یک پرسش کاربردی و بدون وعدهٔ خدمات روشن کنید.",
    );
  if (
    comparison &&
    !/(?:^|\n)(?:\|[^|\n]+\|[^|\n]+\|[^\n]+\|\s*\n){3}\|/u.test(text)
  )
    flag(
      "title",
      d.title,
      "table",
      "جدول مقایسه با ستون معیار، دو گزینه و حداقل سه ردیف لازم است.",
    );
  if (
    comparison &&
    !/(انتخاب (کرد|می)|برگزید|برمی‌گزی|ترجیح (داد|می)|می‌پذیر|می‌گیرد|رد کرد|کنار گذاشت)/u.test(
      text,
    )
  )
    flag(
      "title",
      d.title,
      "decision",
      "مثال را با انتخاب مشخص و شرط تغییر تصمیم تمام کنید.",
    );
  const prior: { id: string; grams: Set<string> }[] = [];
  const sourceWords = context.sources.map((s) => grams(s.note, 12));
  const headings = new Set<string>();
  for (const [i, b] of d.blocks.entries()) {
    const lines = b.text.trim().split(/\n+/);
    const head = lines[0];
    if (
      i &&
      (headings.has(normalize(head)) ||
        head.length < 9 ||
        /^(مقدمه|نتیجه.گیری|جمع.بندی|سخن پایانی|اول زبان مشترک)$/.test(head))
    )
      flag(
        b.id,
        head,
        "heading",
        "تیتر باید تصمیم یا پرسش این بخش را مشخص کند.",
      );
    headings.add(normalize(head));
    for (const line of lines) {
      if (line.split(/\s+/).length > 65)
        flag(
          b.id,
          line,
          "length",
          "بند بیش از ۶۵ واژه است. آن را در محل تغییر پرسش جدا کنید.",
        );
      if (/[يك]|(?:^|\s)(?:می|نمی)\s+(?:شود|کن|توان|خواه|ده|گیر)/u.test(line))
        flag(b.id, line, "fa", "نیم‌فاصله و نویسه‌های فارسی را بازبینی کنید.");
      if (
        /بیشتر صاحب.خانه|همه مشتریان|در دنیای امروز|لازم به ذکر|همان.طور که می.دانید|می.باشد/.test(
          line,
        )
      )
        flag(
          b.id,
          line,
          "cliche",
          "تعمیم بدون سند یا عبارت قالبی را حذف کنید.",
        );
      if (
        /(?:باز کن|بچرخان|تنظیم کن|جدا کن|وصل کن|باز کنید).{0,30}(?:شیر گاز|برد|محفظه|مشعل)|(?:شیر گاز|برد پکیج|محفظه احتراق|مشعل).{0,32}(?:باز کن|بچرخان|تنظیم کن|جدا کن|وصل کن)|\d+\s*(بار|تومان)|[۰-۹]+\s*(بار|تومان)|ضمانت قطعی|تضمین رتبه|صددرصد|https?:|<[^>]+>|[0۰][9۹][۰-۹0-9]{9}/i.test(
          line,
        )
      )
        flag(
          b.id,
          line,
          "safety",
          "ادعای حساس، پیوند یا دستور فنی نیازمند تأیید مستقل است.",
          true,
        );
      if (normalize(line).split(normalize(context.keyword)).length > 3)
        flag(b.id, line, "stuffing", "تکرار عبارت هدف را کاهش دهید.");
      if (
        !/ایمنی|خطر/.test(line) &&
        [...grams(line, 12)].some((g) => sourceWords.some((s) => s.has(g)))
      )
        flag(
          b.id,
          line,
          "copy",
          "این عبارت با متن شاهد یکسان است. به زبان خودتان بازنویسی کنید.",
        );
      const g = grams(line, 3);
      if (g.size >= 7) {
        const other = prior.find(
          (p) =>
            [...g].filter((x) => p.grams.has(x)).length /
              Math.min(g.size, p.grams.size) >
            0.6,
        );
        if (other)
          flag(
            b.id,
            line,
            "repeat",
            "مضمون مشابه در " + other.id + " آمده است. دو بند را ادغام کنید.",
          );
        prior.push({ id: b.id, grams: g });
      }
    }
  }
  const promises = d.blocks.filter((b) => /\|[^\n]*ت[اأ]یید/.test(b.text));
  const nonTable = text
    .split("\n")
    .filter((l) => !l.startsWith("|"))
    .join(" ");
  if (
    !/با (?:اجازه|ت[اأ]یید)|بدون (?:اجازه|ت[اأ]یید)|تا (?:اجازه|ت[اأ]یید)|موافقت|اجازه بگیر/.test(
      nonTable,
    )
  )
    for (const b of promises)
      flag(
        b.id,
        b.text.split("\n").find((l) => l.includes("تأیید")) ?? b.text,
        "consent",
        "در جدول تأیید مشتری آمده اما متن تعهدی به گرفتن اجازه ندارد. اعلام هزینه به معنی کسب اجازه نیست.",
      );
  for (const b of d.blocks) {
    const match = b.text.match(
      /در این مثال، پیشنهاد .{1,15}را انتخاب کرد|راهنمای عمومی می.گوید|پیشنهاد روشن.تر را جدی.تر بگیرید/,
    );
    if (match)
      flag(
        b.id,
        match[0],
        "clarity",
        "فاعل جمله و معیار تصمیم را مشخص کنید. ارجاع مبهم را حذف کنید.",
      );
    const unsafe = b.text.match(
      /(?:E[0-9۰-۹]+|[0-9۰-۹]+(?:[./٫][0-9۰-۹]+)?\s*(?:بار|تومان|ریال))|(?:پکیج|دستگاه).{0,26}(?:باز کنید|ریست کنید|تنظیم کنید)/iu,
    );
    if (unsafe)
      flag(
        b.id,
        unsafe[0],
        "technical",
        "ادعای عددی یا فنی به مدرک متناسب با مدل و بازبینی متخصص نیاز دارد.",
        true,
      );
  }
  checkVoice(d, context.keyword, text, flag);
  return findings;
}
function checkVoice(
  d: Article,
  keyword: string,
  text: string,
  flag: (b: string, q: string, r: string, m: string) => void,
) {
  const opening = new Map<string, number>();
  for (const block of d.blocks) {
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
