import { expect, it, vi } from "vitest";
import { startProjectBrain } from "./startProjectBrain";

const { initializeBrain, waitUntil } = vi.hoisted(() => ({
  initializeBrain: vi.fn(),
  waitUntil: vi.fn(),
}));
vi.mock("cloudflare:workers", () => ({ waitUntil }));
vi.mock("./projectBrain", () => ({ initializeBrain }));

const actor = {
  userEmail: "a@example.ir",
  userId: "u",
  organizationId: "org",
  role: "owner",
};
const project = { id: "p", domain: "example.ir" };
it("only starts on first domain setup with integration permission", async () => {
  await startProjectBrain({ ...project, domain: null }, actor);
  await startProjectBrain(project, { ...actor, role: "member" });
  await startProjectBrain(project, actor, "example.ir");
  expect(initializeBrain).not.toHaveBeenCalled();
  await startProjectBrain(project, actor, null);
  expect(initializeBrain).toHaveBeenCalledWith(
    {
      projectId: "p",
      organizationId: "org",
      userId: "u",
      userEmail: "a@example.ir",
    },
    "example.ir",
    waitUntil,
  );
});
it("contains initialization errors after project creation", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    initializeBrain.mockRejectedValueOnce(new Error("not available"));
    await expect(startProjectBrain(project, actor)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  } finally {
    warn.mockRestore();
  }
});
