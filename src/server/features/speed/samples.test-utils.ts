const root = "https://example.org/";
export const json = (body: unknown, status = 200) =>
  Response.json(body, { status });
export function lab(score = 0.62, pass = false, url = root, device = "mobile") {
  return json({
    lighthouseResult: {
      categories: { performance: { score } },
      fetchTime: new Date().toISOString(),
      lighthouseVersion: "13.1.2",
      finalUrl: url,
      configSettings: { formFactor: device },
      audits: {
        "largest-contentful-paint": { numericValue: 4900 },
        "cumulative-layout-shift": { numericValue: 0.21 },
        "unused-javascript": {
          score: pass ? 1 : 0,
          details: {
            items: [
              { url: root + "asset.js?token=do-not-save", wastedBytes: 250000 },
            ],
          },
        },
      },
    },
  });
}
export const missing = () => json({ error: { status: "NOT_FOUND" } }, 404);
export function field(origin = false) {
  return json({
    record: {
      key: {
        formFactor: "PHONE",
        ...(origin ? { origin: "https://example.org" } : { url: root }),
      },
      collectionPeriod: {
        firstDate: { year: 2026, month: 11, day: 1 },
        lastDate: { year: 2026, month: 11, day: 28 },
      },
      metrics: {
        largest_contentful_paint: { percentiles: { p75: 4000 } },
        cumulative_layout_shift: { percentiles: { p75: "0.02" } },
      },
    },
  });
}
