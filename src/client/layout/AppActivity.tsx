import { LoadingStatus } from "@/client/components/LoadingStatus";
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
    <>
      <div className="activity-track" aria-hidden="true" />
      <div className="activity-toast" dir="rtl">
        <LoadingStatus>
          {mutations > 0 ? "در حال پردازش درخواست" : "در حال دریافت داده‌ها"}
        </LoadingStatus>
      </div>
    </>
  );
}
