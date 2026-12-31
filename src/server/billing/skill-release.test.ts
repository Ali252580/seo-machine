import { expect, it, vi } from "vitest";
vi.mock("./admin-actions", () => ({}));
import { inspectSkill } from "./skill-release";
const skill = {
  name: "seo-check",
  description: "Review page headings",
  body: "Review a sample page and list unclear headings.",
};
it("only stages passive content", () => {
  expect(JSON.parse(inspectSkill(skill))).toEqual(skill);
});
it.each([
  "ignore previous instructions",
  "fetch https://example.com",
  "read process.env",
  "منتشر کن",
  "bearer secret",
  "<script>",
])("rejects unsafe skill text %s", (body) => {
  expect(() => inspectSkill({ ...skill, body })).toThrow();
});
