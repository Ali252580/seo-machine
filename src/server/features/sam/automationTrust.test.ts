import { it, expect } from "vitest";
import { evidenceJson, safeResponse } from "./automationTrust";
import { inReservation, reservation } from "@/server/billing/runCredits";
it("AT25 rejects a mismatched project or org even under the same worker", async () => {
  const customer = { organizationId: "a", projectId: "p", userId: "u" };
  await inReservation({ id: "test", customer, cap: 49, seq: 0 }, async () => {
    for (const changed of [
      { projectId: "p2" },
      { organizationId: "o2" },
      { userId: "b" },
    ])
      expect(() => reservation({ ...customer, ...changed })).toThrow();
  });
});
it("AT26 masks credentials and PII and refuses active markup", () => {
  const safe = evidenceJson({
    token: "example",
    text: "<script>run()</script> user@test.ir +989123456789 sk-proj-aaaaaaaaaaaaa",
  });
  expect(JSON.parse(safe).text).not.toMatch(/script|run|@|912345|sk-/);
  expect(safe).not.toContain("example");
  expect(() => safeResponse('{"report":"<img onerror=alert()>"}')).toThrow();
});
