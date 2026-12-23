import { it, expect } from "vitest";
import { pageMatcher } from "./opportunityPages";
const site = "https://own.ir";
const match = pageMatcher("own.ir", [
  { title: "مزایا و معایب روف گاردن", url: site + "/مزایای-روف-گاردن/" },
  {
    title: "هزینه اجرای روف گاردن &#8211; قیمت روف گاردن",
    url: site + "/price",
  },
  { title: "نمونه کارهای روف گاردن", url: site + "/archive" },
  { title: "قیمت روف گاردن در کرج", url: site + "/karaj" },
  { title: "قیمت روف گاردن در تهران", url: "https://other.ir/bad" },
  { title: "روف گاردن در تهران", url: site + "/city" },
  { url: site + "/%D8%A8%D8%A7%D9%85-%D8%B3%D8%A8%D8%B2/" },
]);
it("matches titles and encoded slugs without requiring identical URLs", () => {
  expect(match("مزایا و معایب روف گاردن")?.related).toBe(false);
  expect(match("بام سبز")?.url).toContain("%D8");
});
it("routes related local searches to the right intent without claiming a local match", () => {
  expect(match("تصاویر روف گاردن تهران")).toMatchObject({
    url: site + "/archive",
    related: true,
  });
  expect(match("قیمت روف گاردن در تهران")).toMatchObject({
    url: site + "/price",
    related: true,
  });
  expect(match("قیمت روف گاردن در کرج")?.url).toBe(site + "/karaj");
  expect(match("آبیاری روف گاردن تهران")).toBeUndefined();
});
