import { useRef } from "react";
import { Search, X } from "lucide-react";

export function ListFilter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  function clear() {
    onChange("");
    input.current?.focus();
  }
  return (
    <div className="flex min-h-11 items-center gap-2 rounded-lg border border-base-300 bg-base-100 ps-3 pe-1 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
      <Search
        className="size-4 shrink-0 text-base-content/60"
        aria-hidden="true"
      />
      <input
        ref={input}
        value={value}
        aria-label={label}
        placeholder={label}
        className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            event.stopPropagation();
            clear();
          }
        }}
      />
      {value && (
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-square"
          aria-label="پاک کردن جست‌وجو"
          onClick={clear}
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
