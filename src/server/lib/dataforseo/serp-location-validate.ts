import { z } from "zod";
import { dataforseoPost } from "@/server/lib/dataforseo/core";

const DATAFORSEO_SANDBOX_URL = "https://sandbox.dataforseo.com";

const sandboxTaskSchema = z.object({
  status_code: z.number(),
  status_message: z.string(),
});

/**
 * Ask the DataForSEO sandbox whether a SERP task with this location and
 * language would be accepted. The sandbox returns canned results but validates
 * request fields exactly like production and costs nothing, so a 20000 here
 * means the live endpoint will take the name too.
 */
export function probeSerpLocation(
  locationName: string,
  languageCode: string,
  options: { signal?: AbortSignal } = {},
) {
  return dataforseoPost(
    "/v3/serp/google/organic/live/advanced",
    [
      {
        keyword: "pizza",
        location_name: locationName,
        language_code: languageCode,
        depth: 10,
      },
    ],
    { baseUrl: DATAFORSEO_SANDBOX_URL, signal: options.signal },
  ).then((response) => sandboxTaskSchema.parse(response?.tasks?.[0]));
}
