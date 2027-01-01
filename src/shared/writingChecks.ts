import { checkLanguage } from "./writingLanguage";
import { checkVoice } from "./writingVoice";
import { inferIntent, cleanHeading } from "./editorial";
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
  context: Pick<LiveInput, "keyword" | "brief" | "sources" | "plan">,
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
  const { plan } = context;
  const fa = !plan || plan.locale.startsWith("fa");
  const tokens = (s: string) =>
    normalize(s)
      .replace(/نشتی|آبریزی|آب دادن/g, "چکه")
      .replace(/تعمیرکار|تکنسین/g, "متخصص")
      .split(" ")
      .filter(
        (w) =>
          w.length >= 3 &&
          ![
            "برای",
            "چگونه",
            "چیست",
            "درباره",
            "است",
            "های",
            "the",
            "and",
            "what",
          ].includes(w),
      );
  const related = (s: string, q: string) =>
    !tokens(q).length || tokens(q).some((w) => tokens(s).includes(w));
  function overview() {
    const comparison = (plan?.intent ?? inferIntent(d.title)) === "compare";
    if (
      d.meta.trim().length < 25 ||
      d.meta.length > 165 ||
      !related(d.meta, d.title)
    )
      flag(
        "meta",
        d.meta,
        "meta",
        "مسئله و فایدهٔ متن را در توضیح کوتاه و مرتبط بیاورید.",
      );
    if (!related(text, context.keyword))
      flag(
        "title",
        d.title,
        "topic",
        "ارتباط پاسخ با نیاز خواننده را بررسی کنید.",
      );
    if (!related(d.blocks[0]?.text ?? "", plan?.question || d.title))
      flag(
        "B1",
        d.blocks[0]?.text ?? "",
        "opening",
        "پاسخ اصلی را در ابتدای متن بیاورید.",
      );
    if (
      comparison &&
      (!plan || plan.outline.some((o) => o.format === "table")) &&
      !/^\|[^|\n]+\|[^|\n]+\|[^\n]+\|$/mu.test(text)
    )
      flag(
        "title",
        d.title,
        "table",
        "گزینه‌ها را با معیارهای مشترک طرح مقایسه کنید.",
      );
    if (
      comparison &&
      !/انتخاب|ترجیح|اگر|مناسب|بستگی|depending|choose|when|better for/i.test(
        text,
      )
    )
      flag(
        "title",
        d.title,
        "decision",
        "شرایط مناسب برای هر گزینه را روشن کنید.",
      );
    if (
      plan &&
      d.blocks.map((b) => b.id).join() !==
        ["B1", ...plan.outline.map((o) => o.id)].join()
    )
      flag(
        "title",
        d.title,
        "outline",
        "ترتیب یا شناسهٔ بخش‌ها با طرح تفاوت دارد.",
        true,
      );
    if (
      /<[^>]*>|https?:|TODO|\{\{|\[placeholder|جای خالی|لینک اینجا|(?:^|\n)#\s/i.test(
        [d.title, d.meta, text].join("\n"),
      )
    )
      flag(
        "title",
        d.title,
        "placeholder",
        "پیوند خام، تگ یا جای‌نگهدار را بررسی کنید.",
        true,
      );
    if (
      /پزشک|بیماری|تشخیص|سرمایه.گذاری|دارو|احتراق|پکیج|رادیاتور|medical|investment|boiler/i.test(
        d.title + " " + text,
      )
    )
      flag(
        "title",
        d.title,
        "expert",
        "تأیید متخصص برای این موضوع ثبت نشده است.",
        true,
      );
    if (plan && context.sources.filter((s) => s.proof).length < 3)
      flag(
        "title",
        d.title,
        "limited",
        "کمتر از سه صفحهٔ خوانده‌شده داریم. این نسخه فقط پیش‌نویس است.",
      );
  }
  overview();
  const seen = new Set<string>();
  const prior: { id: string; grams: Set<string> }[] = [];
  const sourceWords = [
    ...context.sources.map((s) => s.note),
    ...(plan?.voice ?? []),
  ].map((s) => grams(s, 12));
  const headings = new Set<string>();
  for (const [i, b] of d.blocks.entries()) {
    const lines = b.text.trim().split(/\n+/);
    const head = lines[0];
    const facts = b.claimIds.map((id) =>
      /^c[1-8]$/.test(id)
        ? context.sources[Number(id.slice(1)) - 1]
        : undefined,
    );
    function checkSection() {
      const rule = plan?.outline.find((o) => o.id === b.id);
      if (
        facts.some((s) => !s?.proof) ||
        b.links.some(
          (id) => !/^L[1-8]$/.test(id) || !plan?.links[Number(id.slice(1)) - 1],
        )
      )
        flag(
          b.id,
          head,
          "citation",
          "برای این ارجاع، منبع خوانده‌شده یا پیوند تأییدشده نداریم.",
          true,
        );
      if (rule && rule.heading !== head)
        flag(
          b.id,
          head,
          "changed",
          "تیتر با طرح تأییدشده متفاوت است.",
          rule.locked,
        );
      if (rule && rule.claimIds.some((id) => !b.claimIds.includes(id)))
        flag(
          b.id,
          head,
          "evidence",
          "مدرک تعیین‌شده برای این بخش را بررسی کنید.",
        );
      if (
        i &&
        (!lines[1] || !related(lines.slice(1).join(" "), rule?.goal || head))
      )
        flag(b.id, head, "answer", "پاسخ به این زیرعنوان را بازبینی کنید.");
      if (i && cleanHeading(head) !== head)
        flag(
          b.id,
          head,
          "clarify",
          "پیشنهاد کوتاه‌تر «" + cleanHeading(head) + "»",
        );
      if (
        /(?:بهترین در|تضمین قطعی|صددرصد|مجوز رسمی|سال سابقه|money.back guarantee|guaranteed return|licensed by)/i.test(
          b.text,
        )
      )
        flag(
          b.id,
          head,
          "brand-proof",
          "این ادعای تجاری به مدرک تأییدشده نیاز دارد.",
          true,
        );
    }
    checkSection();
    checkLanguage(b, fa, flag);

    if (
      i &&
      (headings.has(normalize(head)) ||
        head.length < 3 ||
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
      if (normalize(line) && seen.has(normalize(line)))
        flag(b.id, line, "duplicate", "این سطر یا پرسش پیش‌تر آمده است.");
      seen.add(normalize(line));
      for (const number of line.matchAll(
        /(?:[E][۰-۹0-9]+|[0-9۰-۹]+(?:[./٫٬,][0-9۰-۹]+)*\s*(?:بار|تومان|ریال|٪|%|دلار|bar\b|USD\b))/giu,
      )) {
        const exact = facts.some(
          (s) => s?.proof && s.scope && s.note.includes(number[0]),
        );
        flag(
          b.id,
          number[0],
          exact ? "expert" : "technical",
          exact
            ? "محدوده و عدد مستند را متخصص بررسی کند."
            : "عدد یا مدل در مدرک مرتبط ثبت نشده است.",
          !exact,
        );
      }
      if (line.split(/\s+/).length > 65)
        flag(
          b.id,
          line,
          "length",
          "بند بیش از ۶۵ واژه است. آن را در محل تغییر پرسش جدا کنید.",
        );
      if (
        fa &&
        /[يك]|(?:^|\s)(?:می|نمی)\s+(?:شود|کن|توان|خواه|ده|گیر)/u.test(line)
      )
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
        /(?:باز کن|بچرخان|تنظیم کن|جدا کن|وصل کن|باز کنید).{0,30}(?:شیر گاز|برد|محفظه|مشعل)|(?:شیر گاز|برد پکیج|محفظه احتراق|مشعل).{0,32}(?:باز کن|بچرخان|تنظیم کن|جدا کن|وصل کن)|(?:open|adjust|disconnect).{0,25}(?:gas valve|burner)|ضمانت قطعی|تضمین رتبه|صددرصد|https?:|<[^>]+>|[0۰][9۹][۰-۹0-9]{9}/i.test(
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
      if ([...grams(line, 12)].some((g) => sourceWords.some((s) => s.has(g))))
        flag(
          b.id,
          line,
          "copy",
          "این عبارت با متن شاهد یکسان است. به زبان خودتان بازنویسی کنید.",
          true,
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
  checkClaims(d, text, flag);
  if (fa) checkVoice(d, context.keyword, text, flag);
  return findings;
}
function checkClaims(
  d: Article,
  text: string,
  flag: (
    block: string,
    quote: string,
    rule: string,
    reason: string,
    hard?: boolean,
  ) => void,
) {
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
      /(?:پکیج|دستگاه).{0,26}(?:باز کنید|ریست کنید|تنظیم کنید)/iu,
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
}
