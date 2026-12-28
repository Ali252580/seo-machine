/** Preserve reserved separators and case-sensitive paths. */
export function normalizeEscapes(value: string) {
  return value.replace(/%[a-f0-9]{2}/gi, (escape) => escape.toUpperCase());
}
