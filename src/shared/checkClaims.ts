import type { Article } from "./liveWriting";
export function checkClaims(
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
  const promises = d.blocks.filter((b) =>
    /\|[^\n]*(?:ت[اأ]یید (?:شما|مشتری|کارفرما|مالک)|(?:هزینه|اقدام|تعویض|اجرت|تعمیر)[^\n]*ت[اأ]یید)/.test(
      b.text,
    ),
  );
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
