import { reportFeature, featureLabel, deviceLabel } from "./billingLabels";
type UsageRow = {
  id: string;
  userEmail: string;
  organizationName: string;
  projectId: string | null;
  feature: string;
  device?: string | null;
  provider: string;
  rawCostMicros: number;
  chargedCredits: number;
  balanceAfter: number;
  createdAt: string;
};

// Neutralize spreadsheet formulas in user-supplied names and identifiers.
export const cell = (value: string | number | null) => {
  const text = String(value ?? "");
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
};
export function billingUsageCsv(rows: UsageRow[]) {
  return [
    [
      "ID",
      "User",
      "Account",
      "Project",
      "Feature",
      "Provider",
      "Base cost USD",
      "Credits used",
      "Balance after",
      "Date UTC",
      "Service",
      "Device",
    ],
    ...rows.map((row) => [
      row.id,
      row.userEmail,
      row.organizationName,
      row.projectId,
      reportFeature(row),
      row.provider,
      row.rawCostMicros / 1_000_000,
      row.chargedCredits,
      row.balanceAfter,
      row.createdAt,
      featureLabel(reportFeature(row)),
      deviceLabel(row.device),
    ]),
  ]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}

export function matchesUsage(
  row: UsageRow & { projectName: string | null },
  search: string,
) {
  return [
    row.id,
    row.projectId,
    row.userEmail,
    row.organizationName,
    row.projectName,
    reportFeature(row),
    featureLabel(reportFeature(row)),
    featureLabel(row.provider),
    deviceLabel(row.device),
    row.provider,
  ]
    .join(" ")
    .toLowerCase()
    .replaceAll("ي", "ی")
    .replaceAll("ك", "ک")
    .includes(
      search.trim().toLowerCase().replaceAll("ي", "ی").replaceAll("ك", "ک"),
    );
}
