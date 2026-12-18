import { createPortal } from "react-dom";
import type { KeywordIntent } from "@/types/keywords";
import { FloatingTooltip, useFloatingTooltip } from "./FloatingTooltip";

const COLORS: Record<KeywordIntent, string> = {
  informational: "border-info/30 bg-info/15 text-info",
  commercial: "border-warning/35 bg-warning/20 text-warning",
  transactional: "border-success/30 bg-success/15 text-success",
  navigational: "border-primary/30 bg-primary/15 text-primary",
  unknown: "border-base-300 bg-base-200 text-base-content/60",
};

export const INTENT_LABELS: Record<KeywordIntent, string> = {
  informational: "اطلاعاتی",
  commercial: "بررسی خرید",
  transactional: "اقدام و خرید",
  navigational: "یافتن سایت",
  unknown: "نامشخص",
};
const SHORT_LABELS = INTENT_LABELS;
const DESCRIPTIONS: Record<KeywordIntent, string> = {
  informational: "جست‌وجوی پاسخ یا آموزش",
  commercial: "مقایسهٔ قیمت و گزینه‌ها پیش از خرید",
  transactional: "تمایل به سفارش، رزرو یا خرید",
  navigational: "جست‌وجوی یک سایت یا برند خاص",
  unknown: "برای تشخیص هدف، نتیجه‌های گوگل را بررسی کنید.",
};
export function IntentBadge({ intent }: { intent: KeywordIntent }) {
  const tooltip = useFloatingTooltip<HTMLSpanElement>({ delayMs: 0 });
  const details = {
    label: INTENT_LABELS[intent],
    description: DESCRIPTIONS[intent],
  };

  return (
    <span
      ref={tooltip.triggerRef}
      className={`inline-flex h-6 min-w-11 cursor-help items-center justify-center rounded-full border px-2 text-xs font-semibold leading-none ${COLORS[intent]}`}
      tabIndex={0}
      aria-label={`هدف جست‌وجو · ${details.label}`}
      aria-describedby={tooltip.isOpen ? tooltip.tooltipId : undefined}
      onMouseEnter={tooltip.open}
      onMouseLeave={tooltip.close}
      onFocus={tooltip.open}
      onBlur={tooltip.close}
      onKeyDown={(e) => {
        if (e.key === "Escape") tooltip.close();
      }}
    >
      {SHORT_LABELS[intent]}
      {tooltip.isOpen && typeof document !== "undefined"
        ? createPortal(
            <FloatingTooltip id={tooltip.tooltipId} position={tooltip.position}>
              <span className="block font-semibold">{details.label}</span>
              <span className="mt-1 block">{details.description}</span>
            </FloatingTooltip>,
            tooltip.triggerRef.current?.closest("dialog") ?? document.body,
          )
        : null}
    </span>
  );
}
