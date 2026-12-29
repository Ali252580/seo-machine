import { savedIntent } from "./savedIntent";
import { expect, it } from "vitest";
import { keywordTopics } from "./keywordTopics";
const rows = (keywords: string[]) =>
  keywords.map((keyword, index) => ({
    keyword,
    id: String(index),
    locationCode: 2364,
    languageCode: "fa",
  }));

it("keeps all terms once, separating facets within a shared Persian topic", () => {
  const data = rows([
    "طراحی تراس سبز",
    "تراس سبز",
    "ایده تراس سبز",
    "عکس روف گاردن",
    "نمونه روف گاردن",
    "عکس روف گاردن لاکچری",
    "عکس روف گاردن تهران",
    "تصاویر روف گاردن تهران",
    "تصاویر روف گاردن",
    "مزایا و معایب روف گاردن",
    "قیمت روف گاردن",
    "روف گاردن پشت بام",
    "زیباترین روف گاردن تهران",
    "قیمت روف گاردن در تهران",
    "نمونه روف گاردن در ایران",
    "روف گاردن چیست",
    "اجرای روف گاردن در تهران",
    "اجرای روف گاردن",
    "روف گاردن ساده و ارزان",
  ]);
  expect(
    data.map((row) => savedIntent({ ...row, intent: null }).intent),
  ).toEqual([
    "commercial",
    "unknown",
    "informational",
    ...Array.from({ length: 7 }, () => "informational"),
    "commercial",
    "unknown",
    "informational",
    "commercial",
    "informational",
    "informational",
    "commercial",
    "commercial",
    "commercial",
  ]);
  expect(
    savedIntent({ ...data[0], intent: "navigational", locationCode: 2840 }),
  ).toEqual({ intent: "navigational", estimated: false });
  const result = keywordTopics(data);
  expect(result.map((r) => [r.title, r.rows.length])).toEqual([
    ["روف گاردن", 16],
    ["تراس سبز", 3],
  ]);
  expect(result[0].parts.map((p) => [p.label, p.rows.length])).toEqual([
    ["عکس و نمونه", 8],
    ["راهنما و بررسی", 2],
    ["قیمت و هزینه", 3],
    ["سایر عبارت‌ها", 1],
    ["طراحی و اجرا", 2],
  ]);
  expect(
    new Set(result.flatMap((t) => t.parts.flatMap((p) => p.rows))),
  ).toEqual(new Set(data));
});
it("normalizes characters without changing labels or conflating markets", () => {
  const data = rows([
    "قيمت كف‌پوش چوبی",
    "خرید کف پوش چوبی",
    "کف پوش چوبی",
    "چراغ باغی",
  ]);
  data[2].locationCode = 2840;
  const result = keywordTopics(data);
  expect(result[0].rows).toEqual(data.slice(0, 2));
  expect(result[0].title).toBe("کف پوش چوبی");
  expect(result.slice(1).every((t) => t.independent)).toBe(true);
});
it("never groups solely on commercial qualifiers or common stop words", () => {
  const result = keywordTopics(
    rows(["قیمت خرید چوب", "قیمت خرید کاشی", "چگونه در خانه"]),
  );
  expect(result).toHaveLength(1);
  expect(result[0].independent).toBe(true);
  expect(keywordTopics([])).toEqual([]);
});
it("groups matching phrases on either side of the table's first page", () => {
  const data = rows([
    "قیمت بام سبز",
    ...Array.from({ length: 60 }, (_, i) => "کلمه" + i),
    "بام سبز چیست",
  ]);
  expect(keywordTopics(data)[0].rows).toEqual([data[0], data[61]]);
});
