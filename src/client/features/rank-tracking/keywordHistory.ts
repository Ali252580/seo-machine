import { reverse } from "remeda";
import type { RankKeywordHistoryPoint } from "@/serverFunctions/rank-tracking";
interface HistoryRow {
  observation?: RankKeywordHistoryPoint["observation"];
  runId: string;
  device: "desktop" | "mobile";
  checkedAt: string;
  position: number | null;
  previousPosition: number | null;
}

/**
 * One row per snapshot (newest first) with the previous-check position for the
 * same device, so the Δ column can reuse DeviceRankCell's 4-case logic.
 */
export function buildHistoryRows(
  points: RankKeywordHistoryPoint[],
): HistoryRow[] {
  const prevByDevice = new Map<"desktop" | "mobile", number | null>();
  const sources = new Map<string, string | null | undefined>();
  const rows: HistoryRow[] = [];
  // points are oldest-first; walk forward to capture the prior position.
  for (const p of points) {
    const previousSource = sources.get(p.device);
    const hadPrevious =
      prevByDevice.has(p.device) &&
      (!p.observation ||
        (!!p.observation.source && p.observation.source === previousSource));
    sources.set(p.device, p.observation?.source);
    rows.push({
      observation: p.observation,
      device: p.device,
      runId: p.runId,
      checkedAt: p.checkedAt,
      position: p.position,
      previousPosition: hadPrevious
        ? (prevByDevice.get(p.device) ?? null)
        : null,
    });
    prevByDevice.set(p.device, p.position);
  }
  return reverse(rows);
}

export function deriveDevices(
  points: RankKeywordHistoryPoint[],
): Array<"desktop" | "mobile"> {
  const present = new Set(points.map((p) => p.device));
  return (["desktop", "mobile"] as const).filter((d) => present.has(d));
}
