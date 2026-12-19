import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

export function LoadingStatus({ children }: { children: ReactNode }) {
  return (
    <span
      role="status"
      className="inline-flex max-w-full items-center gap-2 align-middle"
    >
      <Loader2
        className="size-4 shrink-0 motion-safe:animate-spin"
        aria-hidden="true"
      />
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </span>
  );
}
