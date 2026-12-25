import type { FormEvent } from "react";
import { AlertCircle, Search } from "lucide-react";
import { getFieldError, getFormError } from "@/client/lib/forms";
import type { DomainOverviewControlsForm } from "@/client/features/domain/DomainOverviewPage";
import { toSortMode } from "@/client/features/domain/utils";
import type { DomainSortMode } from "@/client/features/domain/types";
import {
  LOCATION_OPTIONS,
  IRAN_LOCATION_CODE,
} from "@/shared/keyword-locations";
import { LocationSelect } from "@/client/components/LocationSelect";
import { ResearchScopeSelect } from "@/client/components/ResearchScopeSelect";
import type { ResearchScope } from "@/shared/researchScope";

type Props = {
  controlsForm: DomainOverviewControlsForm;
  showResearchControls?: boolean;
  isLoading: boolean;
  onSubmit: (event: FormEvent) => void;
  onDomainChange: (domain: string) => void;
  onScopeChange: (scope: ResearchScope) => void;
  onSortChange: (sort: DomainSortMode) => void;
  onLocationChange: (locationCode: number) => void;
};

const DOMAIN_LOCATIONS = LOCATION_OPTIONS.filter(
  (option) => !option.googleAdsOnly || option.code === IRAN_LOCATION_CODE,
);

export function DomainSearchCard({
  controlsForm,
  showResearchControls = true,
  isLoading,
  onSubmit,
  onDomainChange,
  onScopeChange,
  onSortChange,
  onLocationChange,
}: Props) {
  return (
    <div className="rounded-2xl min-w-0 shadow-sm bg-base-100 border border-primary/25">
      <div className="card-body min-w-0 p-4 sm:p-5 gap-4">
        <form
          className="flex flex-col gap-3 lg:flex-row lg:items-center"
          onSubmit={onSubmit}
        >
          <controlsForm.Field name="domain">
            {(field) => {
              const domainError = getFieldError(field.state.meta.errors);

              return (
                <label
                  className={`input input-bordered flex items-center gap-2 w-full lg:flex-1 lg:min-w-0 lg:max-w-md ${domainError ? "input-error" : ""}`}
                >
                  <Search className="size-4 text-base-content/60" />
                  <input
                    className="grow min-w-0"
                    placeholder="دامنه یا نشانی صفحه را وارد کنید"
                    aria-label="دامنه یا نشانی صفحه"
                    value={field.state.value}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                      onDomainChange(event.target.value);
                    }}
                    aria-invalid={domainError ? true : undefined}
                    aria-describedby={
                      domainError ? "domain-input-error" : undefined
                    }
                  />
                </label>
              );
            }}
          </controlsForm.Field>

          {showResearchControls && (
            <controlsForm.Field name="scope">
              {(field) => (
                <ResearchScopeSelect
                  value={field.state.value}
                  className="w-full lg:w-40"
                  onChange={(scope) => {
                    field.handleChange(scope);
                    onScopeChange(scope);
                  }}
                />
              )}
            </controlsForm.Field>
          )}

          <controlsForm.Field name="locationCode">
            {(field) => (
              <LocationSelect
                value={field.state.value}
                options={DOMAIN_LOCATIONS}
                className="w-full lg:w-44 lg:shrink-0"
                onChange={(code) => {
                  field.handleChange(code);
                  onLocationChange(code);
                }}
              />
            )}
          </controlsForm.Field>

          {showResearchControls && (
            <controlsForm.Field name="sort">
              {(field) => (
                <select
                  className="select select-bordered min-w-0 w-full lg:w-36 shrink-0"
                  aria-label="مرتب‌سازی نتایج"
                  value={field.state.value}
                  onChange={(event) => {
                    const next = toSortMode(event.target.value) ?? "traffic";
                    field.handleChange(next);
                    onSortChange(next);
                  }}
                >
                  <option value="rank">بر اساس رتبه</option>
                  <option value="traffic">بر اساس ترافیک</option>
                  <option value="volume">بر اساس حجم جستجو</option>
                  <option value="score">بر اساس امتیاز</option>
                  <option value="cpc">بر اساس CPC</option>
                </select>
              )}
            </controlsForm.Field>
          )}

          <controlsForm.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <button
                type="submit"
                className="btn btn-primary shrink-0 px-6"
                disabled={isLoading || isSubmitting}
              >
                {isLoading || isSubmitting ? "در حال دریافت…" : "جستجو"}
              </button>
            )}
          </controlsForm.Subscribe>
        </form>

        <controlsForm.Field name="domain">
          {(field) => {
            const domainError = getFieldError(field.state.meta.errors);

            return domainError ? (
              <p id="domain-input-error" className="text-sm text-error">
                {domainError}
              </p>
            ) : null;
          }}
        </controlsForm.Field>

        <controlsForm.Subscribe selector={(state) => state.errorMap.onSubmit}>
          {(submitError) => {
            const errorMessage = getFormError(submitError);

            return errorMessage ? (
              <div className="rounded-lg border border-error/30 bg-error/10 p-3 text-sm text-error flex items-start gap-2">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            ) : null;
          }}
        </controlsForm.Subscribe>
      </div>
    </div>
  );
}
