import { normalizeEscapes } from "@/shared/urlEscapes";

// Preserve original snapshots. Suppress only demonstrably identical encoded URLs.
export function keepStoredIssue(row: {
  issueType: string;
  pageUrl: string;
  detailsJson: string | null;
}) {
  if (
    !row.detailsJson ||
    (row.issueType !== "canonicalized-page" &&
      row.issueType !== "canonical-conflict")
  )
    return true;
  try {
    const details = JSON.parse(row.detailsJson);
    const [a, b] =
      row.issueType === "canonicalized-page"
        ? [row.pageUrl, details.canonicalUrl]
        : [details.htmlCanonical, details.headerCanonical];
    return (
      typeof a !== "string" ||
      typeof b !== "string" ||
      normalizeEscapes(a) !== normalizeEscapes(b)
    );
  } catch {
    return true;
  }
}
