import { expect, it, vi } from "vitest";
import { createPageSampler } from "./competitionPages";
import type { OrganicHit } from "./competitionSnapshot";
const read = vi.hoisted(() => vi.fn());
vi.mock("@/server/lib/scrape", () => ({ readPages: read }));
vi.mock(
  "@/server/features/project-context/repositories/ProjectContextRepository",
  () => ({
    ProjectContextRepository: {
      listCompetitors: async () => [{ domain: "rival.test" }],
    },
  }),
);
it("only samples configured rivals, caps reads, reuses both devices and tolerates blocked pages", async () => {
  read
    .mockRejectedValueOnce(new Error("blocked"))
    .mockResolvedValue({
      pages: [{ text: "some public content ".repeat(30) }],
    });
  const sample = await createPageSampler("project", Date.now() + 60000);
  const hits: OrganicHit[] = Array.from({ length: 10 }, (_, i) => ({
    position: i + 1,
    url: "https://rival.test/" + i,
  }));
  hits.unshift({ position: 1, url: "https://notrival.test/" });
  const mobile = hits.map((hit) => ({ ...hit }));
  await Promise.all([sample(hits), sample(mobile)]);
  expect(read).toHaveBeenCalledTimes(6);
  expect(hits[0].contentHash).toBeUndefined();
  expect(hits[1].contentHash).toBeUndefined();
  expect(hits[2].contentHash).toHaveLength(64);
  expect(mobile[2].contentHash).toBe(hits[2].contentHash);
});
