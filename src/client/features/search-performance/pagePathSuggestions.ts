import { sort as sortCopy } from "remeda";
const languageNames = new Intl.DisplayNames(["en"], {
  type: "language",
  fallback: "none",
});
const utilityDirectories = new Set([
  "feed",
  "search",
  "wp-admin",
  "wp-content",
  "wp-includes",
  "wp-json",
]);

function isLanguagePrefix(segment: string): boolean {
  const match =
    /^([a-z]{2})(?:[-_][a-z]{4})?(?:[-_](?:[a-z]{2}|\d{3}))?$/i.exec(segment);
  return Boolean(match && languageNames.of(match[1]));
}

export function pagePathSuggestions(rows: readonly { key: string }[]) {
  const counts = new Map<string, number>();
  const seenPages = new Set<string>();
  for (const { key } of rows) {
    const url = URL.canParse(key) ? new URL(key) : null;
    if (!url || !["http:", "https:"].includes(url.protocol)) continue;

    const [, first, second, third, fourth] = url.pathname.split("/");
    if (!first || !second) continue;

    const localized = isLanguagePrefix(first);
    if (localized && !third) continue;
    const directory = localized ? second : first;
    const child = localized ? third : second;
    const grandchild = localized ? fourth : third;
    if (
      utilityDirectories.has(directory.toLowerCase()) ||
      /^feed$/i.test(child) ||
      (/^page$/i.test(directory) && /^\d+$/.test(child)) ||
      (/^page$/i.test(child) && grandchild && /^\d+$/.test(grandchild))
    )
      continue;

    const page = `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
    if (seenPages.has(page)) continue;
    seenPages.add(page);
    const path = localized ? `${first}/${second}` : first;
    counts.set(path, (counts.get(path) ?? 0) + 1);
  }

  // shortcut: first content directory from the sampled pages, plus its locale prefix when present.
  return sortCopy([...counts], (a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([path]) => ({
      label: `/${path}/`,
      expression: `^https?://[^/?#]+/${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(/|$|[?#])`,
    }));
}
