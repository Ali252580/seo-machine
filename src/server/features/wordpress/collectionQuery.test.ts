import { expect, it } from "vitest";
import { collectionQuery, requireWordPressAccess } from "./collectionQuery";

const contributor = { edit_posts: true };
it("checks public pages and editable posts for a contributor", () => {
  for (const filter of [
    { search: "نصب رادیاتور" },
    { slug: "radiator" },
  ] as const) {
    expect(
      Object.fromEntries(collectionQuery("pages", contributor, filter)),
    ).toMatchObject({
      ...filter,
      context: "view",
      status: "publish",
    });
    expect(
      Object.fromEntries(collectionQuery("posts", contributor, filter)),
    ).toMatchObject({
      ...filter,
      context: "edit",
      status: "any",
    });
  }
});
it("keeps draft page coverage for editors", () => {
  expect(
    collectionQuery("pages", { edit_pages: true }, { search: "a" }).get(
      "status",
    ),
  ).toBe("any");
});
it("requires the intended write permission and rejects missing capabilities", () => {
  expect(requireWordPressAccess(contributor, "posts")).toEqual(contributor);
  expect(() => requireWordPressAccess(contributor, "pages")).toThrow();
  expect(() => requireWordPressAccess({})).toThrow();
  expect(() => requireWordPressAccess()).toThrow();
});
