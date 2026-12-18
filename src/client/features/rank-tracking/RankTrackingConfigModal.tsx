import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Info, Loader2, X } from "lucide-react";
import { Modal } from "@/client/components/Modal";
import type { RankTrackingConfig } from "@/types/schemas/rank-tracking";
import { domainField, normalizeDomain } from "@/types/schemas/domain";
import { depthToPages, pagesToDepth } from "@/shared/rank-tracking";
import {
  getLanguageCode,
  isLabsLocationCode,
} from "@/client/features/keywords/locations";
import {
  DEFAULT_RANK_TARGET,
  SERP_LANGUAGE_OPTIONS,
  getIsoCountryCode,
} from "@/shared/keyword-locations";
import { LocationSelect } from "@/client/components/LocationSelect";
import { useProjectMarketQuery } from "@/client/features/projects/useProjectMarket";
import { AddKeywordsPanel } from "./AddKeywordsPanel";
import { SearchTargetingField } from "./SearchTargetingField";
import { KeywordSuggestionStep } from "./KeywordSuggestionStep";
import { useSaveConfigMutations } from "./useSaveConfigMutations";

type Props = {
  projectId: string;
  existingConfig?: RankTrackingConfig | null;
  onClose: () => void;
  onSaved: (createdConfigId?: string) => void;
  onConfigCreated?: () => void;
};

export function RankTrackingConfigModal({
  projectId,
  existingConfig,
  onClose,
  onSaved,
  onConfigCreated,
}: Props) {
  const projectQuery = useProjectMarketQuery(projectId);
  const projectMarket = projectQuery.data;

  if (!existingConfig && !projectMarket) {
    return (
      <Modal
        maxWidth="max-w-lg"
        onClose={onClose}
        labelledBy="rank-config-modal-title"
      >
        <h2 id="rank-config-modal-title" className="sr-only">
          افزودن دامنه
        </h2>
        <div className="grid min-h-40 place-content-center gap-3">
          {projectQuery.isPending ? (
            <span role="status">در حال دریافت تنظیمات پروژه…</span>
          ) : (
            <>
              <p role="alert">تنظیمات پروژه در دسترس نیست.</p>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void projectQuery.refetch()}
              >
                دریافت دوباره
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onClose}
              >
                بستن
              </button>
            </>
          )}
        </div>
      </Modal>
    );
  }

  return (
    <RankTrackingConfigModalContent
      projectId={projectId}
      existingConfig={existingConfig}
      initialDomain={existingConfig?.domain ?? projectMarket?.domain ?? ""}
      onClose={onClose}
      onSaved={onSaved}
      onConfigCreated={onConfigCreated}
    />
  );
}

function RankTrackingConfigModalContent({
  projectId,
  existingConfig,
  initialDomain,
  onClose,
  onSaved,
  onConfigCreated,
}: Props & { initialDomain: string }) {
  const isEdit = !!existingConfig;
  const initialTarget = existingConfig ?? DEFAULT_RANK_TARGET;
  const [step, setStep] = useState<"config" | "keywords" | "suggestions">(
    "config",
  );
  const [domain, setDomain] = useState(initialDomain);
  const [devices, setDevices] = useState<"both" | "desktop" | "mobile">(
    existingConfig?.devices ?? "mobile",
  );
  const [locationCode, setLocationCode] = useState(initialTarget.locationCode);
  const [languageCode, setLanguageCode] = useState(initialTarget.languageCode);
  const [serpDepth, setSerpDepth] = useState(existingConfig?.serpDepth ?? 40);
  const [schedule, setSchedule] = useState<
    RankTrackingConfig["scheduleInterval"]
  >(existingConfig?.scheduleInterval ?? "weekly");
  const [targetingMode, setTargetingMode] = useState<"national" | "local">(
    initialTarget.locationName ? "local" : "national",
  );
  const [locationName, setLocationName] = useState<string | undefined>(
    initialTarget.locationName ?? undefined,
  );
  const [createdConfigId, setCreatedConfigId] = useState<string | null>(null);

  const selectedCountryCode = useMemo(
    () => getIsoCountryCode(locationCode),
    [locationCode],
  );

  const { createMutation, updateMutation } = useSaveConfigMutations({
    projectId,
    existingConfig,
    fields: {
      devices,
      serpDepth,
      locationCode,
      languageCode,
      targetingMode,
      locationName,
      schedule,
    },
    onCreated: (configId) => {
      onConfigCreated?.();
      setCreatedConfigId(configId);
      setStep("keywords");
    },
    onUpdated: () => onSaved(),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;
    if (!domain.trim()) {
      toast.error("دامنه را وارد کنید");
      return;
    }
    if (targetingMode === "local" && !locationName) {
      toast.error("برای هدف‌گیری محلی، شهر یا منطقه را انتخاب کنید");
      return;
    }
    const parsedDomain = domainField.safeParse(domain);
    if (!parsedDomain.success) {
      toast.error("یک دامنه معتبر وارد کنید");
      return;
    }
    setDomain(parsedDomain.data);
    if (isEdit) {
      updateMutation.mutate(parsedDomain.data);
    } else {
      createMutation.mutate(parsedDomain.data);
    }
  };

  const handleDomainBlur = () => {
    try {
      setDomain(normalizeDomain(domain));
    } catch {
      // Keep invalid partial input editable; submit validation will show the error.
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  if (step !== "config" && createdConfigId) {
    const closeKeywordStep = () => onSaved(createdConfigId);

    return (
      <Modal
        maxWidth="max-w-3xl"
        onClose={closeKeywordStep}
        labelledBy="keyword-suggestions-title"
      >
        {step === "keywords" ? (
          <div className="space-y-4">
            <h2
              id="keyword-suggestions-title"
              className="text-lg font-semibold"
            >
              اولین کلمات برای ردیابی رتبه
            </h2>
            <p className="text-sm leading-7">
              دامنهٔ <bdi>{domain}</bdi> ذخیره شد. عبارت‌های هدف را بنویسید. با
              افزودن کلمات جدید، اولین بررسی گوگل هم درخواست می‌شود و ممکن است
              اعتبار مصرف کند.
            </p>
            <AddKeywordsPanel
              configId={createdConfigId}
              projectId={projectId}
              onCancel={closeKeywordStep}
              onSuccess={closeKeywordStep}
            />
            {isLabsLocationCode(locationCode) && (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => setStep("suggestions")}
              >
                دریافت پیشنهاد کلمه برای این دامنه
              </button>
            )}
          </div>
        ) : (
          <KeywordSuggestionStep
            configId={createdConfigId}
            projectId={projectId}
            domain={domain}
            locationCode={locationCode}
            onDone={(id) => onSaved(id)}
            onClose={closeKeywordStep}
            onManual={() => setStep("keywords")}
          />
        )}
      </Modal>
    );
  }

  return (
    <Modal
      maxWidth="max-w-lg"
      onClose={onClose}
      labelledBy="rank-config-modal-title"
    >
      <div className="flex items-center justify-between">
        <h2 id="rank-config-modal-title" className="text-lg font-semibold">
          {isEdit ? "ویرایش تنظیمات دامنه" : "افزودن دامنه"}
        </h2>
        <button className="btn btn-ghost btn-sm btn-square" onClick={onClose}>
          <X className="size-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="form-control">
          <label className="label">
            <span className="label-text font-medium">دامنه هدف</span>
          </label>
          <input
            type="text"
            placeholder="example.com"
            className="input input-bordered w-full"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            onBlur={handleDomainBlur}
          />
        </div>

        <div className="form-control">
          <label className="label">
            <span className="label-text font-medium">کشور</span>
          </label>
          <LocationSelect
            value={locationCode}
            onChange={(newLocationCode) => {
              if (newLocationCode === locationCode) return;
              setLocationCode(newLocationCode);
              setLanguageCode(getLanguageCode(newLocationCode));
              const isIran = newLocationCode === DEFAULT_RANK_TARGET.locationCode;
              setTargetingMode(isIran ? "local" : "national");
              setLocationName(isIran ? DEFAULT_RANK_TARGET.locationName : undefined);
            }}
          />
        </div>

        <SearchTargetingField
          mode={targetingMode}
          onModeChange={setTargetingMode}
          locationName={locationName}
          onLocationNameChange={setLocationName}
          countryCode={selectedCountryCode}
        />

        <div className="form-control">
          <label className="label">
            <span className="label-text font-medium">زبان</span>
          </label>
          <select
            className="select select-bordered w-full"
            value={languageCode}
            onChange={(e) => setLanguageCode(e.target.value)}
          >
            {SERP_LANGUAGE_OPTIONS.map((language) => (
              <option key={language.code} value={language.code}>
                {language.label}
              </option>
            ))}
          </select>
          <div className="mt-1.5 text-xs text-base-content/50">
            زبان کشور به‌صورت پیش‌فرض انتخاب می‌شود. زبانی را انتخاب کنید که
            مشتریان شما با آن جستجو می‌کنند.
          </div>
        </div>

        <div className="form-control">
          <label className="label">
            <span className="label-text font-medium">دستگاه‌ها</span>
          </label>
          <select
            className="select select-bordered w-full"
            value={devices}
            onChange={(e) => {
              const value = e.target.value;
              if (
                value === "both" ||
                value === "desktop" ||
                value === "mobile"
              ) {
                setDevices(value);
              }
            }}
          >
            <option value="both">دسکتاپ + موبایل</option>
            <option value="desktop">فقط دسکتاپ</option>
            <option value="mobile">فقط موبایل</option>
          </select>
          <div className="mt-1.5 text-xs text-base-content/50">
            بیشتر جستجوهای گوگل از موبایل انجام می‌شوند؛ گزینه مناسب کاربران خود
            را انتخاب کنید.
          </div>
          {devices === "both" && (
            <div className="mt-1.5 flex items-start gap-1.5 text-xs text-info">
              <Info className="size-3.5 shrink-0 mt-0.5" />
              <span>
                ردیابی هر دو دستگاه برای هر کلمه دو برابر اعتبار مصرف می‌کند
              </span>
            </div>
          )}
        </div>

        <div className="form-control">
          <label className="label">
            <span className="label-text font-medium">زمان‌بندی</span>
          </label>
          <select
            className="select select-bordered w-full"
            value={schedule}
            onChange={(e) => {
              const value = e.target.value;
              if (
                value === "daily" ||
                value === "weekly" ||
                value === "monthly" ||
                value === "manual"
              ) {
                setSchedule(value);
              }
            }}
          >
            <option value="daily">روزانه</option>
            <option value="weekly">هفتگی</option>
            <option value="monthly">ماهانه (پایان ماه)</option>
            <option value="manual">فقط دستی</option>
          </select>
          {schedule === "daily" && (
            <div className="mt-1.5 flex items-start gap-1.5 text-xs text-warning">
              <Info className="size-3.5 shrink-0 mt-0.5" />
              <span>بررسی روزانه ۷ برابر بررسی هفتگی اعتبار مصرف می‌کند</span>
            </div>
          )}
        </div>

        <div className="form-control">
          <label className="label">
            <span className="label-text font-medium">عمق جستجو</span>
          </label>
          <select
            className="select select-bordered w-full"
            value={depthToPages(serpDepth)}
            onChange={(e) => setSerpDepth(pagesToDepth(Number(e.target.value)))}
          >
            {Array.from({ length: 10 }, (_, i) => i + 1).map((pages) => (
              <option key={pages} value={pages}>
                {pages} صفحه (تا {pages * 10} نتیجه)
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
          >
            انصراف
          </button>
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={isPending || !domain.trim()}
          >
            {isPending && <Loader2 className="size-3.5 animate-spin" />}
            {isEdit ? "ذخیره تغییرات" : "افزودن دامنه"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
