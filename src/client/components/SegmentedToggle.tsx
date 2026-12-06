import type { ReactNode } from "react";

interface SegmentedToggleItem<T extends string> {
  value: T;
  icon: ReactNode;
  label: string;
}

export function SegmentedToggle<T extends string>({
  items,
  value,
  onChange,
  showLabels = false,
}: {
  items: SegmentedToggleItem<T>[];
  value: T;
  onChange: (value: T) => void;
  showLabels?: boolean;
}) {
  return (
    <div className="inline-flex rounded-lg bg-base-300 p-0.5">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-label={item.label}
          aria-pressed={value === item.value}
          className={`btn btn-xs min-h-8 pointer-coarse:min-h-11 pointer-coarse:min-w-11 gap-1.5 px-2 ${value === item.value ? "bg-primary/20 text-primary shadow-sm" : "btn-ghost text-base-content/70"}`}
          onClick={() => onChange(item.value)}
          title={item.label}
        >
          {item.icon}
          {showLabels && item.label}
        </button>
      ))}
    </div>
  );
}
