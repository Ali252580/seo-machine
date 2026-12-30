import * as React from "react";
import {
  PROJECT_CONTEXT_SECTION_KEYS,
  PROSE_MAX_CHARS,
  type ProjectContextSectionKey,
} from "@/types/schemas/projectContext";
import { useContextUpdate, type ProjectContextData } from "./shared";
import { resolved, type SiteProfile } from "@/shared/siteProfile";

const SECTION_HINTS: Record<ProjectContextSectionKey, string> = {
  business_overview: "خدمات یا محصولات، مخاطبان و محدودهٔ فعالیت سایت.",
  current_goal: "هدف فعلی سئو، شاخص موفقیت و بازهٔ زمانی آن.",
  positioning: "دلیل انتخاب شما در مقایسه با گزینه‌های دیگر.",
  writing_preferences:
    "لحن متن، واژه‌های نامطلوب و موضوعاتی که نباید پوشش داده شوند.",
};

const SECTION_LABELS: Record<ProjectContextSectionKey, string> = {
  business_overview: "معرفی کسب‌وکار",
  current_goal: "هدف فعلی",
  positioning: "جایگاه و مزیت برند",
  writing_preferences: "ترجیحات نگارش",
};

const SECTION_PLACEHOLDERS: Record<ProjectContextSectionKey, string> = {
  business_overview:
    "مثلاً خدمات اصلی، مشتریان هدف، شهرها و زبان‌های موردنظر را بنویسید.",
  current_goal: "مثلاً افزایش سرنخ‌های ارگانیک خدمات اصلی در شش ماه آینده.",
  positioning:
    "مثلاً مزیت‌های قابل اثبات، تفاوت خدمات و دلیل انتخاب مشتری را بنویسید.",
  writing_preferences:
    "مثلاً فارسی روان و حرفه‌ای؛ بدون ادعای بی‌منبع یا تکرار؛ واژه‌ها و موضوعات ممنوع را مشخص کنید.",
};

export function ProseSections({
  projectId,
  sections,
  profile,
  onSaved,
}: {
  projectId: string;
  sections: ProjectContextData["sections"];
  profile?: SiteProfile;
  onSaved: (context: ProjectContextData, key: string) => void;
}) {
  const update = useContextUpdate(projectId);
  const stored = new Map(sections.map((section) => [section.key, section]));

  const [drafts, set] = React.useState<
    Partial<Record<ProjectContextSectionKey, string>>
  >({});
  const [saved, setSaved] = React.useState("");
  const items = PROJECT_CONTEXT_SECTION_KEYS.map((key) => {
    const row = stored.get(key),
      field = profile?.fields.find((f) => f.key === key);
    const done = field ? resolved(field, row) : row?.updatedBy === "user";
    const conflict = !done && field?.conflict;
    const value =
      row?.updatedBy === "user"
        ? row.content
        : field
          ? field.summary
          : (row?.content ?? "");
    return { key, row, field, done, conflict, value };
  });
  const pending = items.filter((i) => !i.done);
  return (
    <div className="space-y-4">
      <h2 className="font-semibold">
        {pending.length
          ? pending.length.toLocaleString("fa") + " بخش نیازمند بررسی"
          : "اطلاعات تأییدشده"}
      </h2>
      {pending.length > 0 && (
        <p className="text-sm text-base-content/70">
          پاسخ اختیاری است. موارد متناقض تا تأیید شما در نگارش استفاده نمی‌شوند.
        </p>
      )}
      {[...pending, ...items.filter((i) => i.done)].map(
        ({ key, row, field, done, conflict, value }, index) => {
          const text = drafts[key] ?? value;
          const edit = (v: string) => {
            setSaved("");
            set((prev) => ({ ...prev, [key]: v }));
          };
          const submit = (answer: string) => {
            if (!answer.trim() || update.isPending) return;
            update.mutate([{ section: key, content: answer.trim() }], {
              onSuccess: (next) => {
                onSaved(next, key);
                set((prev) => ({ ...prev, [key]: undefined }));
                setSaved(key);
              },
            });
          };
          return (
            <section
              key={key}
              className="border-t border-base-300 pt-4 space-y-3 break-words"
            >
              {pending.length > 0 && index === pending.length && (
                <h2 className="font-semibold">اطلاعات تأییدشده</h2>
              )}
              <div className="flex flex-wrap gap-2 justify-between items-center">
                <h3 className="font-medium">{SECTION_LABELS[key]}</h3>
                <span role="status" className="text-sm">
                  {saved === key
                    ? "ذخیره شد"
                    : conflict
                      ? "اختلاف اطلاعات"
                      : done
                        ? "تأیید شده"
                        : value
                          ? "پیشنهاد سایت"
                          : "تکمیل اختیاری"}
                </span>
              </div>
              {value && (
                <p className="whitespace-pre-line text-sm leading-7">{value}</p>
              )}
              {conflict && field?.summary && field.summary !== value && (
                <p className="border-s-2 border-warning ps-3 text-sm">
                  برداشت از سایت‌ — {field.summary}
                </p>
              )}
              {field?.sources.map((s, i) => (
                <div key={i} className="text-sm text-base-content/75">
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="link link-primary"
                  >
                    {s.title}
                  </a>{" "}
                  «{s.quote}»
                </div>
              ))}
              {!done && (
                <p className="text-sm">
                  {field?.question || (!value ? SECTION_HINTS[key] : "")}
                </p>
              )}
              <fieldset
                disabled={update.isPending}
                className="min-w-0 flex flex-wrap gap-2"
              >
                {!done &&
                  field?.choices.filter(Boolean).map((v, i) => (
                    <button
                      key={i}
                      type="button"
                      className="btn btn-outline h-auto min-h-11 whitespace-normal py-2 text-start font-normal"
                      onClick={() => edit(v)}
                    >
                      {v}
                    </button>
                  ))}
                {drafts[key] === undefined ? (
                  <>
                    {!done && value && (
                      <button
                        type="button"
                        className="btn btn-primary min-h-11"
                        onClick={() => submit(value)}
                      >
                        {conflict && row?.updatedBy === "user"
                          ? "حفظ پاسخ قبلی"
                          : "تأیید"}
                      </button>
                    )}
                    {conflict && field?.summary && field.summary !== value && (
                      <button
                        type="button"
                        className="btn min-h-11"
                        onClick={() => edit(field.summary)}
                      >
                        انتخاب متن سایت
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn min-h-11"
                      onClick={() => edit(value)}
                    >
                      {value ? "ویرایش" : "پاسخ اختصاصی"}
                    </button>
                  </>
                ) : (
                  <>
                    <textarea
                      aria-label={SECTION_LABELS[key]}
                      rows={5}
                      value={text}
                      className="textarea textarea-bordered w-full leading-7"
                      maxLength={PROSE_MAX_CHARS}
                      placeholder={SECTION_PLACEHOLDERS[key]}
                      onChange={(e) => edit(e.target.value)}
                    />
                    <button
                      className="btn btn-primary min-h-11"
                      disabled={!text.trim()}
                      onClick={() => submit(text)}
                    >
                      تأیید و ذخیره
                    </button>
                    <button
                      className="btn min-h-11"
                      onClick={() =>
                        set((prev) => ({ ...prev, [key]: undefined }))
                      }
                    >
                      انصراف
                    </button>
                  </>
                )}
              </fieldset>
              {update.variables?.some(
                (v) => "section" in v && v.section === key,
              ) &&
                (update.isPending ? (
                  <span role="status">در حال ذخیره…</span>
                ) : update.isError ? (
                  <p role="alert" className="text-error">
                    ذخیره نشد. دوباره تلاش کنید.
                  </p>
                ) : null)}
            </section>
          );
        },
      )}
    </div>
  );
}
