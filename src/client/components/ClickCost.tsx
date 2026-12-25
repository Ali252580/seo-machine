import { createContext, useContext } from "react";
import { formatCpc, cpcInput, cpcToUsd, type Quote } from "@/client/lib/cpc";
export const ClickCostRate = createContext<Quote>(null);
export const useClickRate = () => useContext(ClickCostRate);
export function ClickCost({ usd }: { usd?: number | null }) {
  const rate = useClickRate();
  return (
    <bdi
      className="whitespace-nowrap tabular-nums"
      title={
        rate
          ? "هر دلار " + rate.toLocaleString("fa-IR") + " ریال"
          : "نرخ تبدیل در دسترس نیست"
      }
    >
      {formatCpc(usd, rate)}
    </bdi>
  );
}
export function ClickCostFilter({
  value,
  onChange,
  placeholder,
  compact = true,
}: {
  value: string;
  onChange: (usd: string) => void;
  placeholder: string;
  compact?: boolean;
}) {
  const rate = useClickRate();
  const unit = rate ? "ریال" : "دلار";
  const label = placeholder.replace(" CPC", "") + " هزینهٔ کلیک به " + unit;
  return (
    <input
      type="number"
      step={rate ? "1" : "any"}
      min="0"
      inputMode={rate ? "numeric" : "decimal"}
      value={cpcInput(value, rate)}
      onChange={(event) => onChange(cpcToUsd(event.target.value, rate))}
      aria-label={label}
      placeholder={placeholder.replace(" CPC", "") + " (" + unit + ")"}
      title={label}
      className={
        "input input-bordered bg-base-100 min-w-0 w-full " +
        (compact ? "input-xs" : "input-sm")
      }
    />
  );
}
