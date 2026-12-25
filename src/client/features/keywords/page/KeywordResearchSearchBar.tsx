import { Search } from "lucide-react";
import { useId } from "react";
import { getFieldError } from "@/client/lib/forms";
import {
  isResultLimit,
  normalizeKeywordMode,
} from "@/client/features/keywords/keywordSearchParams";
import {
  MAX_KEYWORDS_PER_SUBMIT,
  RESULT_LIMITS,
} from "@/client/features/keywords/keywordResearchTypes";
import { isLabsLocationCode } from "@/client/features/keywords/locations";
import { LocationSelect } from "@/client/components/LocationSelect";
import type { KeywordResearchControllerState } from "./types";

type Props = {
  controller: KeywordResearchControllerState;
};

function getTextareaRows(value: string): number {
  const newlines = (value.match(/\n/g) ?? []).length;
  const lines = newlines + 1;
  return Math.min(MAX_KEYWORDS_PER_SUBMIT, Math.max(1, lines));
}

export function KeywordResearchSearchBar({ controller }: Props) {
  const { controlsForm, handleSearchSubmit } = controller;
  const hintId = useId();
  const errorId = useId();

  return (
    <div className="rounded-2xl border border-primary/25 shadow-sm bg-base-100">
      <div className="card-body gap-4 p-4 sm:p-6">
        <form className="grid gap-4" onSubmit={handleSearchSubmit}>
          <controlsForm.Field name="keyword">
            {(field) => {
              const keywordError = getFieldError(field.state.meta.errors);
              const rows = getTextareaRows(field.state.value);

              return (
                <div>
                  <label className="block">
                    <span className="mb-2 block font-semibold">
                      عبارت‌های جست‌وجو
                    </span>
                    <span
                      className={`flex w-full items-start gap-2 rounded-lg border bg-base-100 px-4 py-3 transition-colors focus-within:border-primary ${
                        keywordError ? "border-error" : "border-base-300"
                      }`}
                    >
                      <Search className="mt-0.5 size-4 shrink-0 text-base-content/60" />
                      <textarea
                        id="keyword-research-input"
                        className="grow min-w-0 resize-none bg-transparent text-sm leading-6 outline-none placeholder:text-base-content/40"
                        rows={rows}
                        placeholder="موضوع یا عبارت مرتبط با این سایت را وارد کنید"
                        aria-describedby={
                          keywordError ? `${hintId} ${errorId}` : hintId
                        }
                        aria-invalid={Boolean(keywordError)}
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        onKeyDown={(event) => {
                          // Enter submits. Shift+Enter inserts a newline, so
                          // researching several keywords at once means adding a
                          // line per keyword (or pasting newline-separated ones).
                          if (
                            event.key === "Enter" &&
                            !event.shiftKey &&
                            !event.nativeEvent.isComposing
                          ) {
                            event.preventDefault();
                            void controlsForm.handleSubmit();
                          }
                        }}
                      />
                    </span>
                  </label>
                  <p
                    id={hintId}
                    className="mt-1.5 text-xs leading-6 text-base-content/70"
                  >
                    تا {MAX_KEYWORDS_PER_SUBMIT.toLocaleString("fa-IR")} عبارت
                    را با «،» یا خط جدید جدا کنید. برای خط جدید از{" "}
                    <bdi>Shift + Enter</bdi> استفاده کنید.
                  </p>
                  {keywordError && (
                    <p id={errorId} role="alert" className="text-sm text-error">
                      {keywordError}
                    </p>
                  )}
                </div>
              );
            }}
          </controlsForm.Field>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <details className="min-w-0 w-full sm:flex-1">
              <summary className="text-sm cursor-pointer font-medium py-2">
                کشور، تعداد نتایج و روش تحقیق
              </summary>
              <div className="mt-2 grid gap-3 lg:grid-cols-3">
                <controlsForm.Field name="locationCode">
                  {(field) => (
                    <div className="min-w-0">
                      <span className="mb-1 block text-xs font-medium">
                        کشور هدف
                      </span>
                      <LocationSelect
                        value={field.state.value}
                        onChange={(code) => field.handleChange(code)}
                        className="w-full"
                      />
                    </div>
                  )}
                </controlsForm.Field>

                <controlsForm.Field name="resultLimit">
                  {(field) => (
                    <label className="min-w-0">
                      <span className="mb-1 block text-xs font-medium">
                        تعداد نتایج
                      </span>
                      <select
                        className="select select-bordered w-full"
                        value={field.state.value}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          field.handleChange(isResultLimit(next) ? next : 150);
                        }}
                      >
                        {RESULT_LIMITS.map((limit) => (
                          <option key={limit} value={limit}>
                            تا {limit.toLocaleString("fa-IR")} نتیجه
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </controlsForm.Field>

                <controlsForm.Field name="locationCode">
                  {(location) =>
                    isLabsLocationCode(location.state.value) && (
                      <controlsForm.Field name="mode">
                        {(field) => (
                          <label className="min-w-0">
                            <span className="mb-1 block text-xs font-medium">
                              نوع پیشنهاد
                            </span>
                            <select
                              className="select select-bordered w-full"
                              value={field.state.value}
                              onChange={(event) =>
                                field.handleChange(
                                  normalizeKeywordMode(event.target.value),
                                )
                              }
                            >
                              <option value="auto">خودکار</option>
                              <option value="related">کلمات مرتبط</option>
                              <option value="suggestions">پیشنهادها</option>
                              <option value="ideas">ایده‌ها</option>
                            </select>
                          </label>
                        )}
                      </controlsForm.Field>
                    )
                  }
                </controlsForm.Field>
              </div>
            </details>
            <button
              type="submit"
              className="btn btn-primary w-full px-6 sm:w-auto sm:shrink-0"
            >
              <Search className="size-4" aria-hidden="true" /> جست‌وجو
            </button>
          </div>
        </form>
        <controlsForm.Field name="locationCode">
          {(locationField) =>
            isLabsLocationCode(locationField.state.value) ? (
              <controlsForm.Field name="clickstream">
                {(field) => (
                  <div className="rounded-lg bg-base-200/60 p-3">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        className="toggle toggle-sm toggle-primary"
                        checked={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.target.checked)
                        }
                      />
                      <span className="text-sm font-medium text-base-content/80">
                        حجم جست‌وجوی اصلاح‌شده با دادهٔ کلیک
                      </span>
                    </label>
                    <p className="mt-1 text-xs leading-6 text-base-content/70">
                      برآورد جداگانهٔ حجم عبارت‌های مشابه، مصرف اعتبار را دو
                      برابر می‌کند.
                    </p>
                  </div>
                )}
              </controlsForm.Field>
            ) : locationField.state.value === 2364 ? (
              <p className="text-xs leading-6 text-base-content/70">
                دریافت نتایج زندهٔ تهران ممکن است اعتبار مصرف کند. پیشنهادها و
                حجم ماهانه در سطح ایران‌اند.
              </p>
            ) : (
              <p className="text-xs leading-6 text-base-content/70">
                پیشنهادها و حجم تخمینی از Google Ads هستند. سختی رتبه‌گیری ممکن
                است موجود نباشد.
              </p>
            )
          }
        </controlsForm.Field>
      </div>
    </div>
  );
}
