import {
  parseKeywordInput,
  keywordResearchExportRow,
  KEYWORD_RESEARCH_HEADERS,
} from "../state/keywordControllerActions";
import { describe, expect, it, vi } from "vitest";

// The hook module pulls in the server functions it calls, whose graph reaches
// Workers-only bindings that don't resolve outside workerd.
vi.mock("cloudflare:workers", () => ({ env: {} }));

import { buildKeywordResearchRequest } from "./useKeywordResearchData";

const baseInput = {
  projectId: "project_1",
  keywordInput: "technical seo",
  locationCode: 2704,
  resultLimit: 150 as const,
  mode: "auto" as const,
  clickstream: false,
};

describe("buildKeywordResearchRequest", () => {
  it("carries an explicitly selected location without a language", () => {
    const request = buildKeywordResearchRequest(baseInput);

    expect(request).toMatchObject({ locationCode: 2704 });
    expect(request).not.toHaveProperty("languageCode");
  });

  it("leaves the location undefined for the server to resolve", () => {
    const request = buildKeywordResearchRequest({
      ...baseInput,
      locationCode: undefined,
    });

    expect(request).toMatchObject({ locationCode: undefined });
    expect(request).not.toHaveProperty("languageCode");
  });
});
it("supports Persian separators and keeps market volume and site impressions in different export columns", () => {
  expect(parseKeywordInput("باغ، بام سبز\nتهران")).toEqual([
    "باغ",
    "بام سبز",
    "تهران",
  ]);
  const row = keywordResearchExportRow({
    keyword: "باغ",
    iranResearch: true,
    searchVolume: null,
    cpc: null,
    keywordDifficulty: null,
    competition: null,
    trend: [],
    intent: "unknown",
    siteStats: {
      start: "2026-01-01",
      end: "2026-01-28",
      position: 4.5,
      clicks: 0,
      impressions: 115,
    },
  });
  expect(row).toHaveLength(KEYWORD_RESEARCH_HEADERS.length);
  expect(row[1]).toBe("");
  expect(row[7]).toBe(115);
  expect(row[8]).toBe(0);
});
