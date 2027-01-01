import { WorkspaceTitle } from "@/client/components/WorkspaceTitle";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { identity, sortBy } from "remeda";
import {
  AlertCircle,
  ArrowLeft,
  Columns3,
  SearchCheck,
  Sparkles,
} from "lucide-react";
import { explorePrompt } from "@/serverFunctions/ai-search";
import {
  HostedPlanGate,
  type HostedPlanGateState,
} from "@/client/features/billing/HostedPlanGate";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { PromptExplorerForm } from "@/client/features/ai-search/components/PromptExplorerForm";
import { PromptExplorerResults } from "@/client/features/ai-search/components/PromptExplorerResults";
import { PromptExplorerLoadingState } from "@/client/features/ai-search/components/PromptExplorerLoadingState";
import { PromptExplorerHistorySection } from "@/client/features/ai-search/components/PromptExplorerHistorySection";
import { AiSearchPaidPlanGate } from "@/client/features/ai-search/components/AiSearchPaidPlanGate";
import { usePromptExplorerSearchHistory } from "@/client/hooks/usePromptExplorerSearchHistory";
import {
  PROMPT_EXPLORER_MAX_PROMPT_LENGTH,
  type PromptExplorerModel,
  type WebSearchCountryCode,
} from "@/types/schemas/ai-search";

type PromptExplorerFormValues = {
  prompt: string;
  highlightBrand: string;
  models: PromptExplorerModel[];
  webSearch: boolean;
  webSearchCountryCode: WebSearchCountryCode;
};

type Props = {
  projectId: string;
  urlState: PromptExplorerFormValues;
  onSubmit: (values: PromptExplorerFormValues) => void;
  webLocationUnavailable?: boolean;
};

const PROMPT_EXPLORER_BULLETS = [
  {
    icon: Columns3,
    title: "مقایسهٔ هم‌زمان دستیارها",
    body: "یک سؤال را با دستیارهای انتخابی اجرا کنید و پاسخ‌ها را کنار هم ببینید.",
  },
  {
    icon: SearchCheck,
    title: "بررسی منابع پاسخ",
    body: "منابعی را که هر پاسخ به آن‌ها استناد کرده بررسی کنید.",
  },
  {
    icon: Sparkles,
    title: "بررسی نام برند",
    body: "ببینید نام برند شما در متن پاسخ یا منابع ذکر شده است یا نه.",
  },
];

export function PromptExplorerPage(props: Props) {
  return (
    <HostedPlanGate>
      {(planGate) => <PromptExplorerPageInner {...props} planGate={planGate} />}
    </HostedPlanGate>
  );
}

function PromptExplorerPageInner({
  projectId,
  urlState,
  onSubmit,
  webLocationUnavailable,
  planGate,
}: Props & { planGate: HostedPlanGateState }) {
  const [form, setForm] = useState<PromptExplorerFormValues>(urlState);
  const [validationError, setValidationError] = useState<string | null>(null);

  const {
    history,
    isLoaded: historyLoaded,
    addSearch,
    removeHistoryItem,
  } = usePromptExplorerSearchHistory(projectId);

  const trimmedPrompt = urlState.prompt.trim();
  const hasActivePrompt = trimmedPrompt.length > 0;

  const [cap, setCap] = useState<50 | 100 | 250>(100);
  const [fresh, setFresh] = useState(false);
  const exploreQuery = useMutation({
    mutationFn: (values: PromptExplorerFormValues) =>
      explorePrompt({
        data: {
          ...values,
          highlightBrand: values.highlightBrand || undefined,
          projectId,
          cap,
          fresh,
        },
      }),
    retry: false,
  });
  const submitted = exploreQuery.variables;
  const current =
    submitted &&
    submitted.prompt === trimmedPrompt &&
    submitted.highlightBrand === urlState.highlightBrand.trim() &&
    submitted.webSearch === urlState.webSearch &&
    submitted.webSearchCountryCode === urlState.webSearchCountryCode &&
    submitted.models.join() === urlState.models.join();
  // Sync form to URL state — covers initial mount, browser back/forward, and
  // cmd+click history navigation (in the originating tab nothing changes; in
  // a new tab the form mounts populated from the URL).
  useEffect(() => {
    setForm(urlState);
    setValidationError(null);
  }, [urlState]);

  // Persist successful searches to history. Run on isSuccess so failed
  // requests don't pollute recent searches. The dedup ref prevents repeat
  // adds when downstream renders create new urlState references.
  const lastAddedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!current || !hasActivePrompt || !exploreQuery.isSuccess) return;
    const key = [
      trimmedPrompt,
      urlState.highlightBrand.trim(),
      sortBy(urlState.models, identity()).join(","),
      urlState.webSearch,
      urlState.webSearchCountryCode,
    ].join("|");
    if (lastAddedKeyRef.current === key) return;
    lastAddedKeyRef.current = key;
    addSearch({
      prompt: trimmedPrompt,
      highlightBrand: urlState.highlightBrand.trim(),
      models: urlState.models,
      webSearch: urlState.webSearch,
      webSearchCountryCode: urlState.webSearchCountryCode,
    });
  }, [
    current,
    hasActivePrompt,
    exploreQuery.isSuccess,
    trimmedPrompt,
    urlState.highlightBrand,
    urlState.models,
    urlState.webSearch,
    urlState.webSearchCountryCode,
    addSearch,
  ]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = form.prompt.trim();
    if (trimmed.length === 0) {
      setValidationError("یک سؤال وارد کنید.");
      return;
    }
    if (trimmed.length > PROMPT_EXPLORER_MAX_PROMPT_LENGTH) {
      setValidationError(
        `سؤال باید کمتر از ${PROMPT_EXPLORER_MAX_PROMPT_LENGTH} نویسه باشد.`,
      );
      return;
    }
    if (form.models.length === 0) {
      setValidationError("دست‌کم یک دستیار را انتخاب کنید.");
      return;
    }
    setValidationError(null);
    const approved = {
      ...form,
      prompt: trimmed,
      highlightBrand: form.highlightBrand.trim(),
    };
    if (exploreQuery.isPending || planGate.isFreePlan) return;
    onSubmit(approved);
    exploreQuery.mutate(approved);
  };

  const errorMessage =
    current && exploreQuery.isError
      ? getStandardErrorMessage(exploreQuery.error)
      : null;
  const isLoading = exploreQuery.isPending;
  const resultData = current && hasActivePrompt ? exploreQuery.data : undefined;

  const updateForm = <K extends keyof PromptExplorerFormValues>(
    key: K,
    value: PromptExplorerFormValues[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (validationError) setValidationError(null);
  };

  return (
    <div className="px-4 py-4 pb-24 overflow-auto md:px-6 md:py-6 md:pb-8">
      <div className="mx-auto max-w-7xl space-y-4">
        <WorkspaceTitle
          kind="prompt"
          title="کاوش پرامپت"
          detail={
            planGate.isFreePlan ? undefined : isLoading ? (
              "در انتظار پاسخ مدل‌ها…"
            ) : errorMessage ? (
              "بررسی کامل نشد"
            ) : hasActivePrompt ? (
              <span className="truncate">{trimmedPrompt}</span>
            ) : (
              "مقایسهٔ پاسخ دستیارها به یک پرسش"
            )
          }
        />

        <div className="px-1 text-sm leading-6">
          <details>
            <summary className="cursor-pointer font-medium text-primary min-h-11 content-center">
              راهنمای بررسی
            </summary>
            <p>
              سؤال مشتری را بنویسید و دستیارها را انتخاب کنید. برای دیدن
              اشاره‌ها، نام برند را هم وارد کنید.
            </p>
          </details>
          <p className="text-xs text-base-content/60">
            بررسی هر پرسش ممکن است اعتبار مصرف کند. پاسخ یک پرسش، رتبهٔ ثابت
            برند را نشان نمی‌دهد.
          </p>
        </div>

        {planGate.isFreePlan ? (
          <AiSearchPaidPlanGate
            feature="کاوش پرامپت"
            description="پاسخ دستیارها و منابعشان را برای یک سؤال مقایسه کنید."
            bullets={PROMPT_EXPLORER_BULLETS}
          />
        ) : (
          <>
            <fieldset
              className="flex flex-wrap gap-3 items-center text-sm"
              disabled={isLoading}
            >
              <label className="flex items-center gap-2">
                سقف هر مدل
                <select
                  className="select w-28"
                  value={cap}
                  onChange={(e) =>
                    setCap(
                      e.target.value === "50"
                        ? 50
                        : e.target.value === "250"
                          ? 250
                          : 100,
                    )
                  }
                >
                  {[50, 100, 250].map((n) => (
                    <option key={n} value={n}>
                      {n.toLocaleString("fa")}
                    </option>
                  ))}
                </select>
              </label>
              <span>
                حداکثر {(new Set(form.models).size * cap).toLocaleString("fa")}{" "}
                اعتبار · DataForSEO
              </span>
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  className="checkbox checkbox-sm"
                  checked={fresh}
                  onChange={(e) => setFresh(e.target.checked)}
                />
                دریافت تازه به‌جای پاسخ ذخیره‌شده
              </label>
            </fieldset>
            <PromptExplorerForm
              form={form}
              onPromptChange={(value) => updateForm("prompt", value)}
              onHighlightBrandChange={(value) =>
                updateForm("highlightBrand", value)
              }
              onModelsChange={(value) => updateForm("models", value)}
              onWebSearchChange={(value) => updateForm("webSearch", value)}
              onCountryChange={(value) =>
                updateForm("webSearchCountryCode", value)
              }
              onSubmit={handleSubmit}
              isLoading={isLoading}
              validationError={validationError}
              webLocationUnavailable={webLocationUnavailable}
            />

            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-error/30 bg-error/10 p-3 text-sm text-error"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            ) : null}

            {isLoading ? (
              <PromptExplorerLoadingState modelCount={form.models.length} />
            ) : resultData ? (
              <>
                <div>
                  <Link
                    from="/p/$projectId/prompt-explorer"
                    to="/p/$projectId/prompt-explorer"
                    params={{ projectId }}
                    search={{}}
                    replace
                    className="btn btn-ghost btn-sm gap-2 px-0 text-base-content/70 hover:bg-transparent"
                  >
                    <ArrowLeft className="size-4" />
                    جست‌وجوهای اخیر
                  </Link>
                </div>
                <PromptExplorerResults result={resultData} />
              </>
            ) : !errorMessage ? (
              <PromptExplorerHistorySection
                projectId={projectId}
                history={history}
                historyLoaded={historyLoaded}
                onRemoveHistoryItem={removeHistoryItem}
              />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
