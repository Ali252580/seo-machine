/** Compare the same ten organic positions in each market-matched snapshot. */
export function compareClusterSerps(
  left: { rank: number; url: string }[],
  right: { rank: number; url: string }[],
) {
  function results(items: typeof left) {
    const urls = new Map<string, string>();
    const ranks = new Set<number>();
    for (const { url, rank } of items) {
      if (!Number.isInteger(rank) || rank < 1 || rank > 10 || ranks.has(rank))
        continue;
      try {
        const value = new URL(url);
        if (
          !["http:", "https:"].includes(value.protocol) ||
          value.username ||
          value.password
        )
          continue;
        for (const name of [...value.searchParams.keys()])
          if (/^(utm_|gclid$|fbclid$)/i.test(name))
            value.searchParams.delete(name);
        value.searchParams.sort();
        ranks.add(rank);
        urls.set(
          value.host.toLowerCase() +
            value.pathname.replace(/\/+$/, "") +
            value.search,
          url,
        );
      } catch {
        /* Missing or malformed organic URL. */
      }
    }
    return urls;
  }
  const a = results(left),
    b = results(right);
  const shared = [...a].filter(([key]) => b.has(key)).map(([, url]) => url);
  const verdict =
    a.size !== 10 || b.size !== 10
      ? "incomplete"
      : shared.length >= 7
        ? "same-target"
        : shared.length >= 4
          ? "cluster"
          : shared.length >= 2
            ? "link"
            : "separate";
  return { shared, leftCount: a.size, rightCount: b.size, verdict } as const;
}
