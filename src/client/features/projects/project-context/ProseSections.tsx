import {
  BriefcaseBusiness,
  Target,
  BadgeCheck,
  PenLine,
  ChevronDown,
  CheckCircle2,
} from "lucide-react";
import * as React from "react";
import {
  PROJECT_CONTEXT_SECTION_KEYS,
  PROSE_MAX_CHARS,
  type ProjectContextSectionKey,
} from "@/types/schemas/projectContext";
import { useContextUpdate, type ProjectContextData } from "./shared";
import { resolved, type SiteProfile } from "@/shared/siteProfile";

const icons = {
  business_overview: BriefcaseBusiness,
  current_goal: Target,
  positioning: BadgeCheck,
  writing_preferences: PenLine,
};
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
    const choices =
      field?.choices.filter((v) => v && v !== value && v !== field.summary) ??
      [];
    return {
      key,
      row,
      field,
      done,
      conflict,
      value,
      choices,
      question: field?.question || (!value ? SECTION_HINTS[key] : ""),
    };
  });
  const pending = [
    ...items.filter((i) => i.conflict),
    ...items.filter((i) => !i.done && !i.conflict),
  ];
  const [expanded, expand] = React.useState<ProjectContextSectionKey | null>(
    pending[0]?.key ?? null,
  );
  const completed = items.length - pending.length;
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-base">
            {pending.length ? "نیازمند بررسی" : "اطلاعات تأییدشده"}
          </h2>
          <span className="text-xs font-medium text-base-content/75">
            {completed.toLocaleString("fa")} از{" "}
            {items.length.toLocaleString("fa")} تأیید شده
          </span>
        </div>
        <div className="flex gap-1.5" aria-hidden="true">
          {items.map(({ key }, i) => (
            <span
              key={key}
              className={
                "h-1.5 flex-1 rounded-full " +
                (i < completed ? "bg-success" : "bg-base-300")
              }
            />
          ))}
        </div>
        {pending.some((i) => i.conflict) && (
          <p className="text-sm leading-6 text-base-content/75">
            تا وقتی اختلاف‌ها را تأیید نکنید، از آن‌ها در نگارش استفاده نمی‌شود.
          </p>
        )}
      </div>
      {[...pending, ...items.filter((i) => i.done)].map(
        (
          { key, row, field, done, conflict, value, choices, question },
          index,
        ) => {
          const Icon = icons[key];
          const open = expanded === key;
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
                expand(pending.find((item) => item.key !== key)?.key ?? null);
              },
            });
          };
          return (
            <React.Fragment key={key}>
              {pending.length > 0 && index === pending.length && (
                <h2 className="pt-3 font-bold">اطلاعات تأییدشده</h2>
              )}
              <section
                className={
                  "min-w-0 overflow-hidden rounded-2xl border bg-base-100 wrap-anywhere " +
                  (open ? "border-primary/40 shadow-sm" : "border-base-300")
                }
              >
                <h3>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={"field-" + key}
                    onClick={() => expand(open ? null : key)}
                    className="flex w-full items-center gap-3 p-3 sm:p-4 text-start hover:bg-base-200/50 focus-visible:outline-offset-[-3px]"
                  >
                    <span
                      className={
                        "grid size-9 place-items-center shrink-0 rounded-xl " +
                        (done
                          ? "bg-success/10 text-success"
                          : "bg-primary/10 text-primary")
                      }
                    >
                      {done ? <CheckCircle2 size={19} /> : <Icon size={19} />}
                    </span>
                    <span className="flex flex-1 items-start min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <span className="font-bold text-sm sm:text-base">
                        {SECTION_LABELS[key]}
                      </span>
                      <FieldStatus
                        editing={drafts[key] !== undefined}
                        saved={saved === key}
                        done={done}
                        conflict={!!conflict}
                        value={value}
                      />
                    </span>
                    <ChevronDown
                      size={18}
                      className={
                        open
                          ? "rotate-180 text-primary"
                          : "text-base-content/60"
                      }
                    />
                  </button>
                </h3>
                <div
                  id={"field-" + key}
                  hidden={!open}
                  className="border-t border-base-300 p-4 sm:p-5 space-y-4"
                >
                  {" "}
                  {value && drafts[key] === undefined && (
                    <p className="whitespace-pre-line text-sm leading-7">
                      {conflict && (
                        <strong className="block text-xs text-base-content/70">
                          اطلاعات فعلی
                        </strong>
                      )}
                      {value}
                    </p>
                  )}
                  {conflict && field?.summary && field.summary !== value && (
                    <p className="rounded-xl border-s-4 border-warning bg-warning/10 p-3 text-sm leading-7">
                      <strong className="block text-xs">برداشت از سایت</strong>
                      {field.summary}
                    </p>
                  )}
                  {!!field?.sources.length && (
                    <details className="rounded-lg bg-base-200/60 px-3 text-sm">
                      <summary className="cursor-pointer py-3 font-medium">
                        منابع سایت ({field.sources.length.toLocaleString("fa")})
                      </summary>
                      {field.sources.map((s, i) => (
                        <div
                          key={i}
                          className="border-t border-base-300 py-3 leading-7 text-base-content/75"
                        >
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
                    </details>
                  )}
                  {!done && question && (
                    <p className="text-sm font-semibold leading-7">
                      {question}
                    </p>
                  )}
                  <fieldset
                    disabled={update.isPending}
                    className="min-w-0 flex flex-wrap gap-2 [&_button]:max-w-full [&_button]:h-auto [&_button]:whitespace-normal [&_button]:py-2"
                  >
                    {!done &&
                      drafts[key] === undefined &&
                      choices.map((v, i) => (
                        <button
                          key={i}
                          type="button"
                          className="btn btn-soft btn-primary h-auto min-h-11 whitespace-normal py-2 text-start font-normal"
                          onClick={() => edit(v)}
                        >
                          {v}
                        </button>
                      ))}
                    <div className="flex flex-wrap gap-2 w-full border-t border-base-300 pt-3">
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
                          {conflict &&
                            field?.summary &&
                            field.summary !== value && (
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
                    </div>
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
                </div>
              </section>
            </React.Fragment>
          );
        },
      )}
    </div>
  );
}

function FieldStatus({
  editing,
  saved,
  done,
  conflict,
  value,
}: {
  editing: boolean;
  saved: boolean;
  done: boolean;
  conflict: boolean;
  value: string;
}) {
  return (
    <span
      role="status"
      className={
        "inline-flex rounded-lg px-2 py-1 text-xs " +
        (conflict
          ? "bg-warning/20 text-base-content"
          : done
            ? "bg-success/10 text-base-content"
            : value
              ? "bg-primary/10 text-primary"
              : "bg-base-200")
      }
    >
      {editing
        ? "ذخیره نشده"
        : saved
          ? "ذخیره شد"
          : conflict
            ? "اختلاف اطلاعات"
            : done
              ? "تأیید شده"
              : value
                ? "پیشنهاد سایت"
                : "تکمیل اختیاری"}
    </span>
  );
}
