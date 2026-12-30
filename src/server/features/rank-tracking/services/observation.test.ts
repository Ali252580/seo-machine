import { expect, it } from "vitest";
import { encodeRankSnapshot, observation } from "./competitionSnapshot";
const market = {
  domain: "aramax24.ir",
  languageCode: "fa",
  locationCode: 2364,
  serpDepth: 3,
};
const sample = (positions: number[]) =>
  encodeRankSnapshot(market, {
    provider: "sample",
    serpFeatures: [],
    organic: positions.map((position) => ({
      position,
      url: "https://example.com/" + position,
    })),
  });
it("requires complete distinct positions before reporting absence", () => {
  expect(observation(null, market, null, "old").status).toBe(
    "INSUFFICIENT_RESULTS",
  );
  expect(observation(sample([1, 1, 3]), market, null, "a")).toMatchObject({
    actualListings: 2,
    status: "INSUFFICIENT_RESULTS",
  });
  expect(observation(sample([1, 2, 3]), market, null, "b").status).toBe(
    "NOT_IN_OBSERVED_DEPTH",
  );
  expect(
    observation(sample([1, 2, 3]), { ...market, locationCode: 1 }, null, "c")
      .status,
  ).toBe("INSUFFICIENT_RESULTS");
  expect(observation(sample([1]), market, 1, "d").status).toBe("FOUND");
});
