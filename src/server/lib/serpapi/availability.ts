// Advisory only in this runtime. No credentials or customer data are retained.
const held = new Map<string, number>();
export function noteBalance(
  slot: string,
  remaining: number | undefined,
  now = Date.now(),
) {
  if (remaining === undefined || !Number.isFinite(remaining)) return;
  if (remaining <= 0) held.set(slot, now + 300000);
  else held.delete(slot);
}
export function available(slot: string, now = Date.now()) {
  return (held.get(slot) ?? 0) <= now;
}
export const backupSlot = (i: number) => "SERPAPI_FALLBACK_KEYS:" + i;
