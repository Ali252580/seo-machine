import type { FormEvent } from "react";
import { Search } from "lucide-react";
import { ResearchScopeSelect } from "@/client/components/ResearchScopeSelect";
import type { ResearchScope } from "@/shared/researchScope";
import { BRAND_LOOKUP_MAX_INPUT_LENGTH } from "@/types/schemas/ai-search";

type Props = {
  query: string;
  onQueryChange: (next: string) => void;
  scope: ResearchScope;
  onScopeChange: (next: ResearchScope) => void;
  scopeDisabledReason: string | undefined;
  competitors: string;
  onCompetitorsChange: (next: string) => void;
  onSubmit: (event: FormEvent) => void;
  isLoading: boolean;
  validationError: { field: "query" | "competitors"; message: string } | null;
};

export function BrandLookupSearchCard({
  query,
  onQueryChange,
  scope,
  onScopeChange,
  scopeDisabledReason,
  competitors,
  onCompetitorsChange,
  onSubmit,
  isLoading,
  validationError,
}: Props) {
  const queryError = validationError?.field === "query";
  const competitorsError = validationError?.field === "competitors";

  return (
    <div className="rounded-2xl min-w-0 shadow-sm bg-base-100 border border-primary/25">
      <div className="card-body min-w-0 p-4 sm:p-5 gap-4">
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label
              className={`input input-bordered flex min-w-0 w-full lg:flex-1 items-center gap-2 ${
                queryError ? "input-error" : ""
              }`}
            >
              <Search className="size-4 text-base-content/60" />
              <input
                type="text"
                placeholder="نام برند یا دامنه را وارد کنید"
                value={query}
                maxLength={BRAND_LOOKUP_MAX_INPUT_LENGTH}
                onChange={(event) => onQueryChange(event.target.value)}
                aria-invalid={queryError || undefined}
                aria-describedby={
                  queryError ? "brand-lookup-input-error" : undefined
                }
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 grow"
              />
            </label>

            <ResearchScopeSelect
              className="w-full lg:w-44"
              value={scope}
              onChange={onScopeChange}
              disabledReason={scopeDisabledReason}
            />
          </div>

          <div className="flex flex-col gap-1">
            <input
              type="text"
              placeholder="رقبا را با ویرگول جدا کنید"
              value={competitors}
              onChange={(event) => onCompetitorsChange(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              className={`input input-bordered w-full ${
                competitorsError ? "input-error" : ""
              }`}
              aria-label="رقبا"
              aria-invalid={competitorsError || undefined}
              aria-describedby={
                competitorsError ? "brand-lookup-input-error" : undefined
              }
            />
            <p className="text-xs text-base-content/60">
              برای مقایسه، تا ۵ برند یا دامنهٔ رقیب وارد کنید.
            </p>
          </div>
          <button
            type="submit"
            className="btn btn-primary w-full sm:w-auto sm:self-end px-6"
            disabled={isLoading}
          >
            {isLoading ? "در حال بررسی…" : "بررسی برند"}
          </button>
        </form>

        {validationError ? (
          <p id="brand-lookup-input-error" className="text-sm text-error">
            {validationError.message}
          </p>
        ) : null}

        <p className="text-xs text-base-content/60">
          این بررسی از اعتبار حساب استفاده می‌کند.
        </p>
      </div>
    </div>
  );
}
