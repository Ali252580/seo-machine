export type Quote = number | null;
export function displayCpc(usd: number, rate: Quote) {
  return rate ? Math.round(usd * rate) : usd;
}
export function formatCpc(usd: number | null | undefined, rate: Quote) {
  if (usd == null || !Number.isFinite(usd)) return "—";
  return (
    displayCpc(usd, rate).toLocaleString("fa-IR", {
      maximumFractionDigits: rate ? 0 : 4,
    }) + (rate ? " ریال" : " دلار")
  );
}
export function cpcInput(usd: string, rate: Quote) {
  return rate && usd !== "" && Number.isFinite(Number(usd))
    ? String(displayCpc(Number(usd), rate))
    : usd;
}
export function cpcToUsd(value: string, rate: Quote) {
  if (value === "") return "";
  const cleaned = value
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
    .replace(/[٬,]/g, "")
    .replace("٫", ".");
  if (!Number.isFinite(Number(cleaned))) return "";
  return rate ? String(Number(cleaned) / rate) : cleaned;
}
export function cpcHeading(rate: Quote) {
  return rate ? "CPC (IRR)" : "CPC (USD)";
}

export function cpcTable<
  T extends string | number | boolean | null | undefined,
>(headers: string[], rows: T[][], rate: Quote, index: number) {
  return {
    headers: headers.map((h, i) => (i === index ? cpcHeading(rate) : h)),
    rows: rows.map((row) =>
      row.map((v, i) =>
        i === index && typeof v === "number" ? displayCpc(v, rate) : v,
      ),
    ),
  };
}
