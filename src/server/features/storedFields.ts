export function storedField(content: string | null, field: string): unknown {
  const value: unknown = JSON.parse(content ?? "{}");
  if (isRecord(value)) return value[field];
}
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
