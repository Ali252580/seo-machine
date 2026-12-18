import { useQuery } from "@tanstack/react-query";
import { SerpLocationCombobox } from "@/client/components/SerpLocationCombobox";
import { prewarmSerpLocations } from "@/serverFunctions/serp-locations";
import { TEHRAN_LOCATION_NAME } from "@/shared/keyword-locations";

type TargetingMode = "national" | "local";

export function SearchTargetingField({
  mode,
  onModeChange,
  locationName,
  onLocationNameChange,
  countryCode,
}: {
  mode: TargetingMode;
  onModeChange: (mode: TargetingMode) => void;
  locationName: string | undefined;
  onLocationNameChange: (locationName: string | undefined) => void;
  countryCode: string;
}) {
  const iran = countryCode === "ir";
  const tehran =
    iran && mode === "local" && locationName === TEHRAN_LOCATION_NAME;
  // Warm the server-side location cache the moment Local targeting is in
  // play, so the country list is hot before the first keystroke. Best-effort:
  // a failed warm just means the first search is slower, so no retries, and
  // staleTime keeps one warm per country per session.
  useQuery({
    queryKey: ["serp-locations-prewarm", countryCode],
    queryFn: () => prewarmSerpLocations({ data: { countryCode } }),
    enabled: mode === "local" && !tehran,
    staleTime: Infinity,
    retry: false,
  });
  return (
    <div className="form-control">
      <label className="label">
        <span className="label-text font-medium">محدوده جستجو</span>
      </label>
      <div className="flex flex-wrap gap-3">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            className="radio radio-sm"
            checked={mode === "national"}
            onChange={() => {
              onModeChange("national");
              onLocationNameChange(undefined);
            }}
          />
          <span className="text-sm">{iran ? "کل ایران" : "کشوری"}</span>
        </label>
        {iran && (
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              className="radio radio-sm"
              checked={tehran}
              onChange={() => {
                onModeChange("local");
                onLocationNameChange(TEHRAN_LOCATION_NAME);
              }}
            />
            <span className="text-sm">تهران</span>
          </label>
        )}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            className="radio radio-sm"
            checked={mode === "local" && !tehran}
            onChange={() => {
              onModeChange("local");
              onLocationNameChange(undefined);
            }}
          />
          <span className="text-sm">{iran ? "شهر دیگر" : "محلی"}</span>
        </label>
      </div>
      <p className="text-xs text-base-content/50 mt-1.5">
        {tehran ? (
          "موقعیت جست‌وجو روی مرکز تهران تنظیم می‌شود."
        ) : mode === "local" ? (
          <>
            <span className="text-success font-medium">مناسب برای:</span>{" "}
            جستجوهای «نزدیک من»، نام شهر و صفحه‌های خدمات محلی.
          </>
        ) : (
          <>
            هدف‌گیری محلی ممکن است رتبه عبارت‌های بدون موقعیت مکانی را کمتر نشان
            دهد.
          </>
        )}
      </p>
      {mode === "local" && !tehran && (
        <div className="mt-2">
          <SerpLocationCombobox
            value={locationName}
            onChange={onLocationNameChange}
            countryCode={countryCode}
            placeholder="جستجوی شهرها..."
          />
        </div>
      )}
    </div>
  );
}
