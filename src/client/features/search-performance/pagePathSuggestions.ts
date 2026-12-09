export function pagePathSuggestions(rows: readonly { key: string }[]) {
  const counts = new Map<string, number>();
  for (const { key } of rows) {
    const url = URL.canParse(key) ? new URL(key) : null;
    if (!url || !["http:", "https:"].includes(url.protocol)) continue;

    const [, segment, child] = url.pathname.split("/");
    if (!segment || !child) continue;
    counts.set(segment, (counts.get(segment) ?? 0) + 1);
  }

  // shortcut: top-level paths from the first report page; expand if deeper groups are needed.
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([segment]) => ({
      label: `/${segment}/`,
      expression: `^https?://[^/?#]+/${segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(/|$|[?#])`,
    }));
}
