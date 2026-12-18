import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/lib/dataforseo", () => ({
  createDataforseoClient: vi.fn(),
}));

import type { AdsKeywordIdeaItem } from "@/server/lib/dataforseo";
import { createDataforseoClient } from "@/server/lib/dataforseo";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import {
  fetchGoogleAdsResearchRows,
  mapAdsKeywordItems,
} from "./research-data";

describe("mapAdsKeywordItems", () => {
  it("maps Google Ads items to research rows without KD/intent", () => {
    const rows = mapAdsKeywordItems([
      {
        keyword: "Hotel Reykjavik",
        search_volume: 1300,
        cpc: 2.54,
        competition: "HIGH",
        competition_index: 42,
        monthly_searches: [{ year: 2026, month: 5, search_volume: 1300 }],
      },
    ]);

    expect(rows).toEqual([
      {
        keyword: "hotel reykjavik",
        searchVolume: 1300,
        trend: [{ year: 2026, month: 5, searchVolume: 1300 }],
        cpc: 2.54,
        competition: 0.42,
        keywordDifficulty: null,
        intent: "unknown",
      },
    ]);
  });

  it("dedupes case-variant keywords and skips empty ones", () => {
    const items: AdsKeywordIdeaItem[] = [
      { keyword: "northern lights tour", search_volume: 320 },
      { keyword: "Northern Lights Tour", search_volume: 320 },
      { keyword: undefined },
    ];
    const rows = mapAdsKeywordItems(items);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      keyword: "northern lights tour",
      searchVolume: 320,
      competition: null,
      cpc: null,
      trend: [],
    });
  });
});

it("keeps Persian Ads ideas for an Iran search without changing other countries", async () => {
  vi.mocked(createDataforseoClient).mockReturnValue({
    keywords: {
      adsIdeas: vi.fn().mockResolvedValue([
        { keyword: "اجرای روف گاردن", search_volume: 500 },
        { keyword: "Rooftop Bar Melbourne", search_volume: 900 },
      ]),
    },
  } as unknown as ReturnType<typeof createDataforseoClient>);
  const input = {
    seedKeyword: "روف گاردن",
    locationCode: 2364,
    languageCode: "fa",
    resultLimit: 10,
  };
  const billingCustomer = {} as BillingCustomerContext;

  const iran = await fetchGoogleAdsResearchRows(input, billingCustomer);
  expect(iran.map((row) => row.keyword)).toEqual(["اجرای روف گاردن"]);

  const elsewhere = await fetchGoogleAdsResearchRows(
    { ...input, locationCode: 2840 },
    billingCustomer,
  );
  expect(elsewhere).toHaveLength(2);
});
it("rejects foreign metrics and missing monthly data without converting missing values to zero", async () => {
  vi.mocked(createDataforseoClient).mockReturnValue({
    keywords: {
      adsIdeas: vi.fn().mockResolvedValue([
        { keyword: "قیمت باغ", location_code: 2840, search_volume: 1900 },
        {
          keyword: "باغ شمال",
          location_code: 2364,
          language_code: "en",
          search_volume: 1200,
        },
        { keyword: "طراحی باغ", search_volume: 900, cpc: 2.5 },
        { keyword: "طراحی خودرو", location_code: 2364, search_volume: 3000 },
        {
          keyword: "هزینه باغ",
          location_code: 2364,
          language_code: "fa",
          search_volume: 50,
          monthly_searches: [
            { year: 2026, month: 3, search_volume: 0 },
            { year: 2026, month: 2, search_volume: null },
          ],
        },
      ]),
    },
  } as unknown as ReturnType<typeof createDataforseoClient>);
  const rows = await fetchGoogleAdsResearchRows(
    {
      seedKeyword: "باغ",
      locationCode: 2364,
      languageCode: "fa",
      resultLimit: 150,
    },
    {} as BillingCustomerContext,
  );
  expect(rows).toHaveLength(2);
  expect(rows[0]).toMatchObject({
    keyword: "هزینه باغ",
    searchVolume: 50,
    trend: [{ searchVolume: 0 }],
  });
  expect(rows[1]).toMatchObject({
    keyword: "طراحی باغ",
    searchVolume: null,
    cpc: null,
  });
});
