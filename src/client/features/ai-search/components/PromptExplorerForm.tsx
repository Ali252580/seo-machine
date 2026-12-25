import { supportsSearchLocation } from "@/shared/searchLocation";
import type { FormEvent } from "react";
import {
  formatCountryLabel,
  formatModelLabel,
} from "@/client/features/ai-search/platformLabels";
import {
  PROMPT_EXPLORER_MAX_PROMPT_LENGTH,
  PROMPT_EXPLORER_MODELS,
  DEFAULT_WEB_COUNTRY,
  WEB_SEARCH_COUNTRY_CODES,
  type PromptExplorerModel,
  type WebSearchCountryCode,
} from "@/types/schemas/ai-search";

type FormValues = {
  prompt: string;
  highlightBrand: string;
  models: PromptExplorerModel[];
  webSearch: boolean;
  webSearchCountryCode: WebSearchCountryCode;
};

type Props = {
  form: FormValues;
  onPromptChange: (value: string) => void;
  onHighlightBrandChange: (value: string) => void;
  onModelsChange: (value: PromptExplorerModel[]) => void;
  onWebSearchChange: (value: boolean) => void;
  onCountryChange: (value: WebSearchCountryCode) => void;
  onSubmit: (event: FormEvent) => void;
  isLoading: boolean;
  validationError: string | null;
  webLocationUnavailable?: boolean;
};

function isCountryCode(value: string): value is WebSearchCountryCode {
  return (WEB_SEARCH_COUNTRY_CODES as readonly string[]).includes(value);
}

function parseCountryCode(value: string): WebSearchCountryCode {
  return isCountryCode(value) ? value : DEFAULT_WEB_COUNTRY;
}

export function PromptExplorerForm({
  form,
  onPromptChange,
  onHighlightBrandChange,
  onModelsChange,
  onWebSearchChange,
  onCountryChange,
  onSubmit,
  isLoading,
  validationError,
  webLocationUnavailable,
}: Props) {
  const unlocalized = form.models.filter(
    (m) => !supportsSearchLocation(m, form.webSearchCountryCode),
  );
  const toggleModel = (model: PromptExplorerModel) => {
    if (form.models.includes(model)) {
      onModelsChange(form.models.filter((m) => m !== model));
    } else {
      onModelsChange([...form.models, model]);
    }
  };

  const promptCharCount = form.prompt.length;
  const promptOverLimit = promptCharCount > PROMPT_EXPLORER_MAX_PROMPT_LENGTH;

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-2xl min-w-0 shadow-sm bg-base-100 border border-primary/25"
    >
      <div className="card-body min-w-0 p-4 sm:p-5 gap-4">
        <div className="space-y-1.5">
          <label
            className="block text-sm font-medium"
            htmlFor="prompt-explorer-prompt"
          >
            سؤال مشتری
          </label>
          <textarea
            id="prompt-explorer-prompt"
            className={`textarea textarea-bordered w-full resize-none ${
              promptOverLimit ? "textarea-error" : ""
            }`}
            rows={3}
            value={form.prompt}
            maxLength={PROMPT_EXPLORER_MAX_PROMPT_LENGTH + 50}
            onChange={(event) => onPromptChange(event.target.value)}
            aria-invalid={promptOverLimit ? true : undefined}
            placeholder="سؤال مشتری را وارد کنید"
            autoFocus
          />
          <div className="flex items-center justify-between text-xs text-base-content/60">
            <span
              className={`tabular-nums ${promptOverLimit ? "font-medium text-error" : ""}`}
            >
              {promptCharCount}/{PROMPT_EXPLORER_MAX_PROMPT_LENGTH}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              className="block text-sm font-medium"
              htmlFor="prompt-explorer-brand"
            >
              نام برند برای بررسی (اختیاری)
            </label>
            <input
              id="prompt-explorer-brand"
              type="text"
              className="input input-bordered w-full"
              value={form.highlightBrand}
              onChange={(event) => onHighlightBrandChange(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <fieldset className="@container min-w-0">
            <legend className="block text-sm font-medium">دستیارها</legend>
            <div className="grid grid-cols-2 @[25rem]:grid-cols-4 gap-2 pt-1.5">
              {PROMPT_EXPLORER_MODELS.map((model) => {
                const isActive = form.models.includes(model);
                return (
                  <label
                    key={model}
                    className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-base-300 has-checked:border-primary/45 has-checked:bg-primary/5 motion-safe:transition-colors hover:border-primary"
                  >
                    <input
                      type="checkbox"
                      className="checkbox checkbox-primary checkbox-sm"
                      checked={isActive}
                      onChange={() => toggleModel(model)}
                    />
                    <bdi dir="ltr" className="text-sm font-medium">
                      {formatModelLabel(model)}
                    </bdi>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-base-300 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="checkbox checkbox-sm"
                checked={form.webSearch}
                onChange={(event) => onWebSearchChange(event.target.checked)}
              />
              <span className="text-sm">
                جست‌وجوی وب فعال باشد (برای پاسخ‌های به‌روزتر)
              </span>
            </label>
            {form.webSearch && (
              <select
                id="prompt-explorer-country"
                aria-label="موقعیت جستجوی وب"
                className="select select-bordered select-sm min-w-0 sm:max-w-xs"
                value={form.webSearchCountryCode}
                onChange={(event) =>
                  onCountryChange(parseCountryCode(event.target.value))
                }
              >
                {WEB_SEARCH_COUNTRY_CODES.map((code) => (
                  <option key={code} value={code}>
                    {formatCountryLabel(code)}
                  </option>
                ))}
              </select>
            )}
          </div>
          <button
            type="submit"
            className="btn btn-primary w-full sm:w-auto shrink-0 px-6"
            disabled={isLoading || form.models.length === 0}
          >
            {isLoading ? "در حال بررسی…" : "اجرای بررسی"}
          </button>
        </div>

        {form.webSearch && unlocalized.length > 0 && (
          <p className="text-xs leading-6 text-base-content/70" role="status">
            جست‌وجوی{" "}
            <bdi dir="ltr">{unlocalized.map(formatModelLabel).join(", ")}</bdi>{" "}
            بدون محدودیت کشور انجام می‌شود.
          </p>
        )}
        {webLocationUnavailable && (
          <p className="text-sm leading-7 text-base-content/70">
            این سرویس کشور پروژه را پوشش نمی‌دهد. جست‌وجوی وب با کشور انتخابی
            انجام می‌شود.
          </p>
        )}

        {validationError ? (
          <p className="text-sm text-error">{validationError}</p>
        ) : null}
      </div>
    </form>
  );
}
