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
    const details: unknown = JSON.parse(row.detailsJson);
    if (!details || typeof details !== "object") return true;
    const [a, b] =
      row.issueType === "canonicalized-page"
        ? [row.pageUrl, "canonicalUrl" in details ? details.canonicalUrl : null]
        : [
            "htmlCanonical" in details ? details.htmlCanonical : null,
            "headerCanonical" in details ? details.headerCanonical : null,
          ];
    return (
      typeof a !== "string" ||
      typeof b !== "string" ||
      normalizeEscapes(a) !== normalizeEscapes(b)
    );
  } catch {
    return true;
  }
}
