import { expect, it, vi } from "vitest";
import { consent, startProjectBrain } from "./startProjectBrain";
const { prepareSite } = vi.hoisted(() => ({ prepareSite: vi.fn() }));
vi.mock("./prepareSite", () => ({ prepareSite }));
const actor = {
  userEmail: "a@example.ir",
  userId: "u",
  organizationId: "org",
  role: "owner",
};
const project = { id: "p", domain: "example.ir" };
const approved = consent.parse({
  projectId: "p",
  domain: "example.ir",
  cap: 300,
  memory: false,
  version: "",
  requestId: crypto.randomUUID(),
});
it("does not queue work on save, refresh or missing consent", async () => {
  for (let i = 0; i < 3; i++) await startProjectBrain(project, actor);
  await expect(
    startProjectBrain({ ...project, domain: null }, actor, approved),
  ).rejects.toThrow("CONFLICT");
  await expect(
    startProjectBrain(project, { ...actor, role: "member" }, approved),
  ).rejects.toThrow("FORBIDDEN");
  expect(prepareSite).not.toHaveBeenCalled();
  await startProjectBrain(project, actor, approved);
  expect(prepareSite).toHaveBeenCalledOnce();
});
