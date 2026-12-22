import { expect, it } from "vitest";
import { mediaSlots, photoBrief, uploadedSections } from "./articleMedia";
import { editingNotes } from "./articleEditing";
import { inspectArticleDraft } from "@/shared/articleDraft";
import {
  buildElementorTemplate,
  readElementorTemplate,
} from "./elementorTemplate";
const content =
  "<p>روف گاردن فضایی سبز روی بام است.</p><h2>محل نشستن</h2><p>کنار <strong>نیمکت</strong> فلاورباکس قرار دارد.</p><h3>مسیر رفت‌وآمد</h3><p>راه دسترسی به آب</p>";
const media = {
  id: 7,
  url: "https://site.test/wp-content/p.webp",
  alt: "نیمکت چوبی کنار فلاورباکس",
  mediaType: "image/webp",
  preview: "https://site.test/wp-content/p.webp",
};
it("keeps the photo brief tied to the local section, without importing HTML or adjacent copy", () => {
  const [cover, main, sub] = mediaSlots(content);
  expect(cover.excerpt).toContain("روی بام");
  const brief = photoBrief(main, "بام سبز", "روف گاردن");
  expect(brief).toContain("نیمکت");
  expect(brief).not.toMatch(/strong|دسترسی/);
  expect(sub.label).toContain("مسیر");
  expect(sub.excerpt).toBe("راه دسترسی به آب");
  expect(mediaSlots("<h2>خالی</h2><h2>بدون متن</h2>")).toHaveLength(1);
  expect(uploadedSections({ x: { ...media, url: "" } })).toEqual({});
});
it("round trips cover, inline media, alt and original safe text with no stale heading matches", () => {
  const [, main, sub] = mediaSlots(content);
  const sections = { [main.key]: media, [sub.key]: { ...media, id: 9 } };
  const input = {
    kind: "post" as const,
    title: "بام سبز",
    content,
    image: media,
    sections,
  };
  const template = buildElementorTemplate(input);
  expect(template.content[0].elements.map((e) => e.widgetType)).toEqual([
    "image",
    "text-editor",
    "image",
    "text-editor",
    "image",
  ]);
  const restored = readElementorTemplate(JSON.stringify(template));
  expect(restored.content).toBe(content);
  expect(restored.sections[main.key].alt).toBe(media.alt);
  expect(restored.sections[sub.key].id).toBe(9);
  expect(
    buildElementorTemplate({
      ...input,
      content: "<h2>موضوع دیگر</h2><p>متن</p>",
    }).content[0].elements,
  ).toHaveLength(2);
  expect(() =>
    readElementorTemplate(
      JSON.stringify(template).replaceAll(media.url, "javascript:alert(1)"),
    ),
  ).toThrow();
});
it("flags filler, a forced comparison, long sentences and weak anchors without rewriting a legitimate comparison", () => {
  const draft = inspectArticleDraft(
    "<p>در دنیای امروز " +
      "واژه ".repeat(45) +
      '</p><h2>تفاوت با تراس سبز</h2><p><a href="https://site.test/">اینجا</a></p>',
  );
  const notes = editingNotes(draft, "روف گاردن چیست", false).join(" ");
  expect(notes).toContain("در دنیای امروز");
  expect(notes).toContain("تراس سبز");
  expect(notes).toContain("دو جمله");
  expect(notes).toContain("مقصد لینک");
  expect(editingNotes(draft, "مقایسه دو طرح", true).join(" ")).not.toContain(
    "تراس سبز",
  );
  expect(
    editingNotes(inspectArticleDraft(content), "روف گاردن چیست", false),
  ).toEqual([]);
});
