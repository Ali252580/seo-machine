import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { useEffect, useState } from "react";

// Leave silent refreshes, prefetching and fast requests out of the global indicator.
export function AppActivity() {
  const queries = useIsFetching({
    predicate: (query) =>
      query.state.status === "pending" && query.getObserversCount() > 0,
  });
  const mutations = useIsMutating({
    predicate: (mutation) => !mutation.state.isPaused,
  });
  const active = queries + mutations > 0;
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!active) {
      setVisible(false);
      return;
    }
    const timer = setTimeout(() => setVisible(true), 350);
    return () => clearTimeout(timer);
  }, [active]);
  if (!active || !visible) return null;
  return (
    <progress
      aria-label="در حال پردازش درخواست"
      className="progress progress-primary pointer-events-none fixed inset-x-0 top-0 z-[100] h-1 w-full rounded-none motion-reduce:animate-none"
    />
  );
}
