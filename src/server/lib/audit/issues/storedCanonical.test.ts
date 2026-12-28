import { it, expect } from "vitest";
import { keepStoredIssue } from "./storedCanonical";
it("suppresses only proven historical encoding false positives", () => {
  const pageUrl = "https://site.test/%d8%b9",
    canonicalUrl = "https://site.test/%D8%B9";
  const row = {
    issueType: "canonicalized-page",
    pageUrl,
    detailsJson: JSON.stringify({ canonicalUrl }),
  };
  expect(keepStoredIssue(row)).toBe(false);
  expect(
    keepStoredIssue({
      ...row,
      issueType: "canonical-conflict",
      detailsJson: JSON.stringify({
        htmlCanonical: pageUrl,
        headerCanonical: canonicalUrl,
      }),
    }),
  ).toBe(false);
  expect(keepStoredIssue({ ...row, pageUrl: pageUrl + "?q=1" })).toBe(true);
  expect(keepStoredIssue({ ...row, detailsJson: "invalid" })).toBe(true);
  expect(keepStoredIssue({ ...row, issueType: "missing-title" })).toBe(true);
});
