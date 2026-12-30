import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ExternalUrlCell } from "./url";
import { PageNames } from "./PageName";
import { pageNameKey, shortPageLabel } from "@/shared/pageNames";
import { reportPageLink } from "@/server/features/reports/reportPageLink";
const raw = "https://chekadbam.com/category/نمونه-پروژه-تراس-سبز/";
const url = encodeURI(raw);
function render(label?: string) {
  return renderToStaticMarkup(
    createElement(
      PageNames.Provider,
      {
        value: {
          lookup: new Map([[pageNameKey(raw), "نمونه کارهای تراس سبز"]]),
          request: () => {},
        },
      },
      createElement(ExternalUrlCell, { value: url, label }),
    ),
  );
}
it("uses the supplied title before the project name and the readable slug", () => {
  const long = render("خدمات تأسیسات ".repeat(9));
  expect(long).toContain("…");
  expect(long).not.toContain("خدمات تأسیسات ".repeat(7));
  expect(long).toContain('href="' + url + '"');
  expect(render("عنوان اختصاصی")).toContain("عنوان اختصاصی");
  expect(render(url)).toContain("نمونه کارهای تراس سبز");
  expect(render()).toContain('href="' + url + '"');
  expect(shortPageLabel(url + "?a=1#test")).toBe("نمونه پروژه تراس سبز");
  expect(shortPageLabel("https://example.org/%zz")).toBe("example.org");
});
it("does not mix domains or query parameters and keeps links safe", () => {
  expect(pageNameKey(url)).not.toBe(
    pageNameKey(url.replace("chekadbam", "other")),
  );
  expect(pageNameKey(url + "?id=1")).not.toBe(pageNameKey(url + "?id=2"));
  expect(reportPageLink("javascript:alert(1)")).not.toContain("href=");
  expect(reportPageLink(url)).toContain('href="' + url + '"');
  expect(reportPageLink("https://example.org/%3Cscript%3E")).not.toContain(
    "<script>",
  );
  expect(
    renderToStaticMarkup(
      createElement(ExternalUrlCell, { value: "javascript:alert(1)" }),
    ),
  ).not.toContain("href=");
});
