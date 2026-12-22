import type { inspectArticleDraft } from "@/shared/articleDraft";
import { normalizeTopicText } from "@/shared/contentClusters";
import { definitionQuery, offTopicComparison } from "@/shared/articleFocus";

export function editingNotes(
  draft: ReturnType<typeof inspectArticleDraft>,
  keyword: string,
  comparison: boolean,
) {
  const { text, outline, links } = draft;
  const notes: string[] = [];
  const phrase = text.match(
    /در دنیای (?:امروز|مدرن|کنونی)|در این (?:مقاله|مطلب) (?:قصد داریم|می‌خواهیم|خواهیم)|لازم به ذکر است|بر کسی پوشیده نیست|شایان ذکر است|همان[‌ ]طور که می[‌ ]دانید/u,
  )?.[0];
  if (phrase)
    notes.push(
      "«" + phrase + "» را حذف کنید و همان نکتهٔ اصلی را با زبان مخاطب بگویید.",
    );
  const first = text.slice(0, 280);
  if (
    definitionQuery(keyword) &&
    !comparison &&
    /[آ-ی]/u.test(keyword) &&
    !/(?:است|می‌گویند|یعنی|نام دارد|گفته می‌شود|عبارت است)(?:[.،\s]|$)/u.test(
      first,
    )
  )
    notes.push(
      "در بند اول، اصطلاح را در یک جملهٔ ساده تعریف کنید و کاربردش را با یک مثال نشان دهید.",
    );
  const detour = outline.find((h) =>
    offTopicComparison(keyword, h.title, [], comparison),
  );
  if (detour)
    notes.push(
      "آیا «" +
        detour.title.slice(0, 70) +
        "» به سؤال اصلی پاسخ می‌دهد؟ اگر نه، این بخش را کنار بگذارید.",
    );
  const long = text
    .replace(/\s+/gu, " ")
    .split(/[.؟!\n؛]+/u)
    .find((s) => s.trim().split(/\s+/u).length > 40);
  if (long)
    notes.push(
      "جملهٔ «" +
        long.trim().slice(0, 54) +
        "…» را در محل تغییر ایده به دو جمله تقسیم کنید.",
    );
  if (draft.repeatedHeadings || draft.repeatedParagraphs)
    notes.push("بخش‌های تکراری را ادغام کنید. هر تیتر باید پاسخ تازه‌ای بدهد.");
  if (
    links.some((link) =>
      [
        "اینجا",
        "کلیک کنید",
        "ادامه مطلب",
        "بیشتر بخوانید",
        "اینجا کلیک کنید",
      ].includes(normalizeTopicText(link.label)),
    )
  )
    notes.push("نام مقصد لینک را به‌جای عبارت کلی مثل «اینجا» بنویسید.");
  return notes;
}
