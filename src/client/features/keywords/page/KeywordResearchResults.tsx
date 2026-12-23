import { PublicIdeas } from "./PublicIdeas";
import { IranKeywordFilters } from "./IranKeywordFilters";
import { KeywordResearchDesktopResults } from "./KeywordResearchDesktopResults";
import { KeywordResearchMobileResults } from "./KeywordResearchMobileResults";
import type { KeywordResearchControllerState } from "./types";

type Props = {
  controller: KeywordResearchControllerState;
};

export function KeywordResearchResults({ controller }: Props) {
  return (
    <div className="flex-1 flex flex-col overflow-hidden w-full">
      {controller.iran && <IranKeywordFilters controller={controller} />}
      <PublicIdeas
        projectId={controller.projectId}
        terms={controller.filteredRows
          .filter((r) => controller.selectedRows.has(r.keyword))
          .map((r) => r.keyword)}
      />
      <KeywordResearchDesktopResults controller={controller} />
      <KeywordResearchMobileResults controller={controller} />
    </div>
  );
}
