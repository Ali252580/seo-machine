const split = (value: string) => value.replaceAll("\r\n", "\n").split("\n");
export function changedLines(existing: string, draft: string) {
  const left = split(existing),
    right = split(draft);
  return Array.from({ length: Math.max(left.length, right.length) }, (_, i) => {
    const a = left[i],
      b = right[i];
    if (a === b) return "";
    return [
      a !== undefined ? "- " + (i + 1) + " " + a : "",
      b !== undefined ? "+ " + (i + 1) + " " + b : "",
    ]
      .filter(Boolean)
      .join("\n");
  })
    .filter(Boolean)
    .join("\n");
}
