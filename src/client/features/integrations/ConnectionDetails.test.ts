import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { connectionSite, ConnectionDetails } from "./ConnectionDetails";
it("keeps the property scope and readable labels", () => {
  expect(connectionSite("https://aramax24.ir/")).toBe("aramax24.ir");
  expect(connectionSite("https://www.example.org/store/")).toBe(
    "www.example.org/store/",
  );
  expect(connectionSite("sc-domain:example.org")).toBe("example.org");
  expect(connectionSite("فروشگاه من")).toBe("فروشگاه من");
});
it("separates WordPress identity from the project page title", () => {
  const html = renderToStaticMarkup(
    createElement(ConnectionDetails, {
      site: "https://aramax24.ir/",
      wordpress: true,
      account: "seo-machine",
    }),
  );
  expect(html).toContain('href="https://aramax24.ir/"');
  expect(html).toContain(">aramax24.ir</bdi>");
  expect(html).toContain(">seo-machine</bdi>");
  expect(html).toContain("نام کاربری");
});
