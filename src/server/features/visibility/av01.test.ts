import { it, expect, vi } from "vitest";
import { getProjectNavGroups } from "@/client/navigation/items";
import { authorize } from "./access";
vi.mock("@/server/lib/runtime-env", () => ({ getOptionalEnvValue: vi.fn() }));
it("AV-01 default on for project members, denied roles and per-user blocks fail closed", () => {
  const links = (on = false) =>
    getProjectNavGroups("p", false, on)
      .flatMap((g) => g.items)
      .some((i) => i.to.endsWith("/ai-visibility"));
  expect(links()).toBe(false);
  expect(
    authorize({ role: "owner", projectId: "abc" }, "project:abc", true),
  ).toBe(true);
  expect(() =>
    authorize({ role: "owner", projectId: "abcd" }, "project:abc"),
  ).toThrow();
  expect(() => authorize({ role: "owner" }, "project:abc")).toThrow();
  expect(links(true)).toBe(true);
  expect(authorize({ role: "owner", projectId: "abc" }, undefined)).toBe(true);
  expect(authorize({ role: "member", projectId: "abc" }, undefined)).toBe(
    false,
  );
  expect(() =>
    authorize({ role: "admin", projectId: "abc" }, "false"),
  ).toThrow();
  expect(() =>
    authorize(
      { role: "admin", projectId: "abc", blocked: ["ai-visibility"] },
      undefined,
    ),
  ).toThrow();
  expect(
    getProjectNavGroups("abc", false, true)
      .find((g) => g.label === "هوش مصنوعی")
      ?.items.some((item) => item.to.endsWith("/ai-visibility")),
  ).toBe(true);
  expect(() => authorize({ role: "owner" }, undefined)).toThrow();
  expect(() => authorize({ role: "guest" }, "true")).toThrow();
  expect(() =>
    authorize({ role: "owner", blocked: ["ai-visibility"] }, "true"),
  ).toThrow();
  expect(() => authorize({ role: "member" }, "true", true)).toThrow();
  expect(authorize({ role: "member" }, "true")).toBe(false);
  expect(authorize({ role: "admin" }, "true", true)).toBe(true);
});
