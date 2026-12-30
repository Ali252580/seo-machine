import { createContext, useContext, useEffect } from "react";
import {
  cleanPageTitle,
  compactPageLabel,
  pageNameKey,
  shortPageLabel,
} from "@/shared/pageNames";
export const PageNames = createContext<{
  lookup: ReadonlyMap<string, string>;
  request: () => void;
} | null>(null);
export function PageName({
  url,
  title,
}: {
  url: string;
  title?: string | null;
}) {
  const names = useContext(PageNames);
  const explicit = title?.trim() === url ? "" : cleanPageTitle(title);
  const request = names?.request;
  useEffect(() => {
    if (!explicit) request?.();
  }, [request, explicit]);
  return (
    <bdi>
      {compactPageLabel(
        explicit ||
          cleanPageTitle(names?.lookup.get(pageNameKey(url))) ||
          shortPageLabel(url),
      )}
    </bdi>
  );
}
