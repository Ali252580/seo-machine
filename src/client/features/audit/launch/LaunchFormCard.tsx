import { Link } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { MIN_PAGES } from "@/client/features/audit/launch/types";
import type { useLaunchController } from "@/client/features/audit/launch/useLaunchController";
import { getFieldError, getFormError } from "@/client/lib/forms";
import { PAID_MAX_AUDIT_PAGES } from "@/shared/audit-limits";
import { SUBSCRIBE_ROUTE } from "@/shared/billing";

type Props = {
  launchForm: ReturnType<typeof useLaunchController>["launchForm"];
  commitMaxPagesInput: () => number;
  maxPagesLimit: number;
  lighthouseAvailable: boolean;
};

export function LaunchFormCard({
  commitMaxPagesInput,
  launchForm,
  maxPagesLimit,
  lighthouseAvailable,
}: Props) {
  return (
    <div className="rounded-2xl bg-base-100 shadow-sm border border-primary/25">
      <div className="card-body gap-4 p-4 sm:p-5">
        <h2 className="card-title text-base">شروع ممیزی جدید</h2>

        <form
          className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center"
          onSubmit={(event) => {
            event.preventDefault();
            void launchForm.handleSubmit();
          }}
        >
          <launchForm.Field name="url">
            {(field) => {
              const urlError = getFieldError(field.state.meta.errors);

              return (
                <label
                  className={`input input-bordered w-full lg:col-span-9 ${urlError ? "input-error" : ""}`}
                >
                  <input
                    placeholder="https://example.com"
                    value={field.state.value}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                      if (launchForm.state.errorMap.onSubmit) {
                        launchForm.setErrorMap({ onSubmit: undefined });
                      }
                    }}
                  />
                </label>
              );
            }}
          </launchForm.Field>

          <launchForm.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <button
                type="submit"
                className="btn btn-primary btn-sm w-full lg:col-span-3"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> در حال شروع…
                  </>
                ) : (
                  "شروع خزیدن سایت"
                )}
              </button>
            )}
          </launchForm.Subscribe>

          <details className="lg:col-span-12 min-w-0">
            <summary className="cursor-pointer text-sm font-medium">
              انتخاب صفحات، سقف خزش و بررسی سرعت
            </summary>
            <div className="mt-3 grid w-full grid-cols-1 gap-4 md:grid-cols-2 lg:items-start">
              <LaunchOptions
                launchForm={launchForm}
                commitMaxPagesInput={commitMaxPagesInput}
                maxPagesLimit={maxPagesLimit}
                lighthouseAvailable={lighthouseAvailable}
              />
              {lighthouseAvailable ? (
                <LighthouseOptions launchForm={launchForm} />
              ) : (
                <div
                  className="rounded-lg bg-base-200/40 p-3 text-sm leading-7"
                  dir="rtl"
                >
                  <launchForm.Field name="scope">
                    {(field) => (
                      <>
                        <label className="block mb-2">
                          انتخاب صفحات
                          <select
                            className="select min-h-11 w-full"
                            value={field.state.value}
                            onChange={(e) => {
                              const scope = e.target.value;
                              if (
                                scope === "full" ||
                                scope === "sitemap" ||
                                scope === "key" ||
                                scope === "resume" ||
                                scope === "list"
                              )
                                field.handleChange(scope);
                            }}
                          >
                            <option value="full">
                              کشف خودکار از صفحهٔ شروع و نقشه
                            </option>
                            <option value="sitemap">فقط نقشهٔ سایت</option>
                            <option value="key">فقط صفحات کلیدی پروژه</option>
                            <option value="resume">
                              ادامهٔ صف آخرین ممیزی در گزارشی تازه
                            </option>
                            <option value="list">فهرست دستی</option>
                          </select>
                        </label>
                        {field.state.value === "list" && (
                          <launchForm.Field name="urls">
                            {(list) => (
                              <label>
                                هر خط یک نشانی کامل از همین سایت، بدون پارامتر و
                                حداکثر ۱۰۰ نشانی
                                <textarea
                                  dir="ltr"
                                  className="textarea w-full"
                                  rows={4}
                                  value={list.state.value}
                                  onChange={(e) =>
                                    list.handleChange(e.target.value)
                                  }
                                />
                              </label>
                            )}
                          </launchForm.Field>
                        )}
                        {field.state.value !== "full" && (
                          <p>
                            بررسی تا سقف انتخاب‌شده انجام می‌شود. لینک‌های دیگر
                            دنبال نمی‌شوند.
                          </p>
                        )}
                      </>
                    )}
                  </launchForm.Field>
                  فقط HTML بررسی می‌شود. ممیزی نیمه‌تمام با باز کردن گزارش یا در
                  نوبت بعد ادامه می‌یابد.
                </div>
              )}
            </div>
          </details>
        </form>

        <LaunchErrors launchForm={launchForm} />
      </div>
    </div>
  );
}

function LaunchOptions({
  launchForm,
  commitMaxPagesInput,
  maxPagesLimit,
}: Props) {
  const isFreeLimited = maxPagesLimit < 100;

  return (
    <div className="rounded-lg border border-base-300 bg-base-200/20 p-3 space-y-2">
      <span className="text-xs font-medium text-base-content/75">
        محدودهٔ بررسی
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-base-content/70">حداکثر صفحه‌ها</span>
        <launchForm.Field name="maxPagesInput">
          {(field) => (
            <input
              type="number"
              aria-label="حداکثر صفحه‌ها"
              min={MIN_PAGES}
              max={maxPagesLimit}
              className="input input-bordered input-sm w-28"
              value={field.state.value}
              onChange={(event) => {
                const next = event.target.value;
                if (!/^\d*$/.test(next)) return;
                field.handleChange(next);
                if (launchForm.state.errorMap.onSubmit) {
                  launchForm.setErrorMap({ onSubmit: undefined });
                }
              }}
              onBlur={commitMaxPagesInput}
            />
          )}
        </launchForm.Field>
      </div>
      <p className="text-xs text-base-content/50">
        بین {MIN_PAGES} تا {maxPagesLimit.toLocaleString()} صفحه انتخاب کنید.
        {isFreeLimited ? (
          <>
            {" "}
            <Link
              to={SUBSCRIBE_ROUTE}
              search={{ upgrade: true }}
              className="link link-primary"
            >
              ارتقای اشتراک
            </Link>{" "}
            برای بررسی حداکثر {PAID_MAX_AUDIT_PAGES.toLocaleString("fa")} صفحه.
          </>
        ) : null}
      </p>
    </div>
  );
}

function LighthouseOptions({ launchForm }: Pick<Props, "launchForm">) {
  return (
    <div className="rounded-lg border border-base-300 bg-base-200/20 p-3 space-y-2">
      <label className="flex cursor-pointer items-center gap-2 p-0">
        <launchForm.Field name="runLighthouse">
          {(field) => (
            <input
              type="checkbox"
              className="toggle toggle-sm toggle-primary"
              checked={Boolean(field.state.value)}
              onChange={(event) => field.handleChange(event.target.checked)}
            />
          )}
        </launchForm.Field>
        <span
          className="text-sm font-medium text-base-content/80"
          title="سرعت و مشکلات عملکرد صفحات را بررسی می‌کند."
        >
          بررسی سرعت با Lighthouse
        </span>
      </label>

      <launchForm.Subscribe
        selector={(snapshot) => snapshot.values.runLighthouse}
      >
        {(runLighthouse) =>
          runLighthouse ? (
            <div className="space-y-1">
              <p className="text-xs text-base-content/60">
                برای این بررسی، ۲۰ صفحه از قالب‌های متفاوت سایت نمونه‌گیری
                می‌شود.
              </p>
            </div>
          ) : null
        }
      </launchForm.Subscribe>
    </div>
  );
}

function LaunchErrors({ launchForm }: Pick<Props, "launchForm">) {
  return (
    <div className="space-y-2">
      <launchForm.Field name="url">
        {(field) => {
          const urlError = getFieldError(field.state.meta.errors);

          return urlError ? (
            <p className="text-sm text-error">{urlError}</p>
          ) : null;
        }}
      </launchForm.Field>

      <launchForm.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(submitError) => {
          const errorMessage = getFormError(submitError);

          return errorMessage ? (
            <div className="alert alert-error py-2">
              <span className="text-sm">{errorMessage}</span>
            </div>
          ) : null;
        }}
      </launchForm.Subscribe>
    </div>
  );
}
