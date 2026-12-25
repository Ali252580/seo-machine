import { expect, it } from "vitest";
import {
  DEFAULT_LOCATION_CODE,
  getLanguageCode,
} from "@/shared/keyword-locations";
import { supportsSearchLocation } from "@/shared/searchLocation";
import {
  DEFAULT_WEB_COUNTRY,
  webSearchCountryCodeSchema,
} from "@/types/schemas/ai-search";
import {
  formatModelLabel,
  formatPlatformLabel,
  formatCountryLabel,
} from "./platformLabels";

it("keeps the assistant names consistent across views", () => {
  expect(
    (["chat_gpt", "claude", "gemini", "perplexity"] as const).map(
      formatModelLabel,
    ),
  ).toEqual(["Sam", "Ava", "Leo", "Mia"]);
  expect(formatPlatformLabel("chat_gpt")).toBe("Sam");
});
it("defaults to Iran and Persian without silently substituting another country", () => {
  expect(DEFAULT_LOCATION_CODE).toBe(2364);
  expect(getLanguageCode(DEFAULT_LOCATION_CODE)).toBe("fa");
  expect(webSearchCountryCodeSchema.parse(DEFAULT_WEB_COUNTRY)).toBe("IR");
  expect(formatCountryLabel(DEFAULT_WEB_COUNTRY)).toBe("ایران");
  expect(
    ["chat_gpt", "claude", "gemini", "perplexity"].map((m) =>
      supportsSearchLocation(m, "IR"),
    ),
  ).toEqual([true, false, false, true]);
  expect(supportsSearchLocation("claude", "DE")).toBe(true);
});
