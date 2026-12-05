/** Fold common Persian keyboard variants and spacing for local list filters. */
export function matchesFilter(query: string, ...fields: string[]): boolean {
  const normalize = (text: string) =>
    text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/ك/g, "ک")
      .replace(/[يى]/g, "ی")
      .replace(/[\u064b-\u065f\u0670]/g, "")
      .replace(/[\s\u200c\u200d-]+/g, "");
  const values = fields.map(normalize);
  return query
    .trim()
    .split(/\s+/)
    .every((word) => values.some((value) => value.includes(normalize(word))));
}
