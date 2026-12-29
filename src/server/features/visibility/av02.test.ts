import { it, expect } from "vitest";
import { fixtureDb } from "./fixture-db";
import { resolve, verified } from "./scope";
import { save, current } from "./store";
import { profile, owner } from "./fixture";
it("AV-02 preserves approved names and refuses stale versions or wrong tenants", async () => {
  expect(fixtureDb()).toBeDefined();
  const c = await resolve(owner, true);
  await save(c, profile, 0);
  expect((await current(c))?.profile).toEqual(profile);
  await expect(save(c, profile, 0)).rejects.toThrow("CONFLICT");
  await expect(resolve({ ...owner, organizationId: "b" })).rejects.toThrow(
    "NOT_FOUND",
  );
  expect(verified("example.com.evil.ir", "sc-domain:example.com")).toBeNull();
  await expect(
    save(c, { ...profile, about: "https://other.ir" }, 1),
  ).rejects.toThrow();
});
