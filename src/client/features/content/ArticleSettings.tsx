import {
  articleOptions,
  typeLabels,
  optionsError,
  type ArticleOptions,
} from "@/shared/articleOptions";
const toggle = { auto: "خودکار", on: "فعال", off: "غیرفعال" };
export function ArticleSettings({
  settings: s,
  onChange,
  disabled,
  canSave,
  onSave,
  status,
}: {
  settings: ArticleOptions;
  onChange: (v: ArticleOptions) => void;
  disabled?: boolean;
  canSave?: boolean;
  onSave?: () => void;
  status?: string;
}) {
  function update(key: keyof ArticleOptions, value: string | number) {
    const parsed = articleOptions.safeParse({ ...s, [key]: value });
    if (parsed.success) onChange(parsed.data);
  }
  const pick = (
    key: keyof ArticleOptions,
    label: string,
    choices: Record<string, string>,
  ) => (
    <label className="grid min-w-0 gap-1">
      {label}
      <select
        aria-label={label}
        className="select w-full min-w-0"
        value={s[key]}
        onChange={(ev) => update(key, ev.target.value)}
      >
        {Object.entries(choices).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
  const number = (key: "min" | "max" | "faqCount", label: string) => (
    <label className="grid min-w-0 gap-1">
      {label}
      <input
        className="input w-full"
        dir="ltr"
        type="number"
        min={key === "faqCount" ? 1 : 180}
        max={key === "faqCount" ? 8 : 4000}
        key={s[key]}
        defaultValue={s[key]}
        onBlur={(ev) => {
          const n = ev.target.valueAsNumber;
          if (!articleOptions.safeParse({ ...s, [key]: n }).success)
            ev.target.value = String(s[key]);
          else update(key, n);
        }}
      />
    </label>
  );
  const line = (
    key:
      | "goal"
      | "audience"
      | "custom"
      | "scope"
      | "excluded"
      | "preferred"
      | "avoided",
    label: string,
    max: number,
  ) => (
    <label className="grid min-w-0 gap-1">
      {label}
      <input
        className="input w-full"
        dir="auto"
        maxLength={max}
        value={s[key]}
        onChange={(ev) => update(key, ev.target.value)}
      />
    </label>
  );
  const error = optionsError(s);
  return (
    <details
      className="rounded-xl border border-base-300 bg-base-100 px-3 text-sm"
      dir="rtl"
    >
      <summary className="cursor-pointer py-3 font-semibold">
        ساختار و طول مقاله
      </summary>
      <fieldset
        disabled={disabled}
        className="@container min-w-0 space-y-3 pb-4"
      >
        <div className="grid gap-3 @min-[18rem]:grid-cols-2">
          {pick("research", "حالت تحقیق", {
            deep: "تحقیق عمیق",
            standard: "استاندارد",
            limited: "پیش‌نویس محدود",
          })}
          {pick("type", "نوع مقاله", typeLabels)}
          {pick("length", "تعداد واژه", {
            auto: "خودکار",
            short: "۵۰۰ تا ۸۰۰",
            standard: "۱٬۲۰۰ تا ۱٬۸۰۰",
            long: "۲٬۰۰۰ تا ۳٬۰۰۰",
            custom: "بازهٔ سفارشی",
          })}
          {s.length === "custom" && (
            <>
              {number("min", "حداقل واژه")}
              {number("max", "حداکثر واژه")}
            </>
          )}
          {pick("language", "زبان مقاله", {
            auto: "زبان پروژه",
            fa: "فارسی",
            en: "انگلیسی",
            ar: "عربی",
            tr: "ترکی",
            de: "آلمانی",
            fr: "فرانسوی",
            es: "اسپانیایی",
          })}
          {pick("tone", "لحن", {
            natural: "روان و حرفه‌ای",
            formal: "رسمی",
            friendly: "صمیمی",
            technical: "تخصصی",
          })}
          {line("audience", "مخاطب", 180)}
          <div className="col-span-full">
            {line("goal", "هدف خواننده", 240)}
          </div>
          {pick("faq", "پرسش‌های متداول", {
            ...toggle,
            custom: "تعداد دلخواه",
          })}
          {s.faq === "custom" && number("faqCount", "تعداد پرسش‌ها")}
          {pick("cta", "دعوت به اقدام", {
            auto: "خودکار",
            contact: "تماس",
            consult: "درخواست مشاوره",
            buy: "خرید",
            read: "مطالعهٔ مقالهٔ مرتبط",
            custom: "متن دلخواه",
            off: "غیرفعال",
          })}
          {s.cta === "custom" && (
            <div className="col-span-full">
              {line("custom", "متن دعوت به اقدام", 215)}
            </div>
          )}
          {pick("toc", "فهرست مطالب", toggle)}
          {pick("table", "جدول", toggle)}
          {pick("images", "تصاویر", toggle)}
          {pick("links", "لینک‌سازی داخلی", toggle)}
        </div>
        <details className="border-t border-base-300 pt-2">
          <summary className="cursor-pointer py-2 font-medium">
            محدودهٔ مقاله و واژگان برند
          </summary>
          <div className="grid gap-3 pt-2 @min-[23rem]:grid-cols-2">
            {" "}
            {line("scope", "محدودهٔ مقاله", 280)}
            {line("excluded", "خارج از محدوده", 280)}
            {line("preferred", "واژه‌های ترجیحی برند", 220)}
            {line("avoided", "واژه‌های ممنوع برند", 220)}
          </div>
        </details>
        {error && (
          <p role="alert" className="text-error">
            {error}
          </p>
        )}
        {canSave && (
          <button
            type="button"
            disabled={!!error}
            className="btn btn-outline btn-sm h-auto min-h-10"
            onClick={onSave}
          >
            ذخیره به‌عنوان پیش‌فرض پروژه
          </button>
        )}
        {status && <p role="status">{status}</p>}
      </fieldset>
    </details>
  );
}
