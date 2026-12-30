import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  saveVisibility,
  type visibilityProfile,
} from "@/serverFunctions/visibility";
import {
  ambiguous,
  profileSchema,
  type Profile,
} from "@/shared/visibility/profile";
export type Data = Awaited<ReturnType<typeof visibilityProfile>>;
const split = (s: string) =>
  s
    .split(/\n/)
    .map((x) => x.trim())
    .filter(Boolean);
const fields = [
  ["name", "نام فارسی"],
  ["latin", "نام لاتین"],
  ["locale", "زبان"],
  ["market", "بازار هدف"],
  ["activity", "نوع فعالیت"],
  ["description", "توضیح مستند"],
  ["about", "نشانی درباره ما (اختیاری)"],
  ["contact", "نشانی تماس"],
  ["aliases", "نام‌های دیگر"],
  ["services", "خدمات"],
  ["regions", "مناطق فعالیت"],
  ["social", "پیوندهای عمومی تأییدشده"],
  ["competitors", "رقبا · نام | دامنه"],
  ["pages", "صفحات اولویت‌دار · نشانی | موضوع | سؤال | پاسخ قابل مشاهده"],
] as const;
const lists = new Set([
  "aliases",
  "services",
  "regions",
  "social",
  "pages",
  "competitors",
]);
export function ProfileForm({
  data,
  projectId,
  onSaved,
}: {
  data: Data;
  projectId: string;
  onSaved: () => void;
}) {
  const p = data.current?.profile;
  const base = p ?? data.initial;
  const initial: Partial<
    Record<(typeof fields)[number][0], string | string[]>
  > = {
    ...base,
    locale: base?.locale ?? "fa-IR",
    market: base?.market ?? "ایران",
    competitors: (p?.competitors ?? data.suggestions)
      .map((x) => (x.name ?? x.domain) + " | " + x.domain)
      .join("\n"),
    pages: base?.pages
      .map((x) =>
        [
          x.url,
          x.topic,
          ...(x.question ? [x.question, "answer" in x ? x.answer : ""] : []),
        ].join(" | "),
      )
      .join("\n"),
  };
  const [draft, setDraft] = useState<Profile>();
  const [invalid, setInvalid] = useState("");
  const save = useMutation({
    mutationFn: (profile: Profile) =>
      saveVisibility({
        data: { projectId, profile, expected: data.current?.version ?? 0 },
      }),
    onSuccess: () => {
      setDraft(undefined);
      onSaved();
    },
  });
  return (
    <details
      id="visibility-brand"
      open={!p}
      className="rounded-2xl border border-base-300 bg-base-100 p-4"
    >
      <summary className="cursor-pointer font-bold">
        {p
          ? "اطلاعات برند · " + p.name + " · نسخهٔ " + data.current?.version
          : "تأیید اطلاعات برند"}
      </summary>
      {!p && data.initial && (
        <p className="my-3 text-sm" role="status">
          اطلاعات پیشنهادی را بررسی کنید و بخش‌های خالی را تکمیل کنید.
        </p>
      )}
      <p className="my-3 text-sm">
        فقط اطلاعات عمومی و تأییدشده وارد کنید. برای فهرست‌ها هر مورد را در یک
        سطر بنویسید. سؤال و پاسخ اختیاری‌اند.
      </p>
      <form
        onChange={() => {
          setDraft(undefined);
          setInvalid("");
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const text = (k: string) => {
            const value = f.get(k);
            return typeof value === "string" ? value.trim() : "";
          };
          const entries = Object.fromEntries(
            fields.map(([k]) => [k, lists.has(k) ? split(text(k)) : text(k)]),
          );
          const result = profileSchema.safeParse({
            ...entries,
            confirmed: true,
            competitors: split(text("competitors")).map((row) => {
              const [name, domain] = row.split("|").map((part) => part.trim());
              return { name, domain };
            }),
            pages: split(text("pages")).map((row) => {
              const [url, topic, question = "", answer = ""] = row
                .split("|")
                .map((part) => part.trim());
              return { url, topic, question, answer };
            }),
          });
          if (!result.success) {
            setInvalid(
              "ورودی نامعتبر · " +
                fields.find(
                  ([k]) => k === result.error.issues[0]?.path[0],
                )?.[1],
            );
            return;
          }
          setDraft(result.data);
        }}
      >
        <fieldset
          disabled={!data.manage || save.isPending}
          className="grid min-w-0 gap-4 md:grid-cols-2"
        >
          {fields.map(([key, label]) => {
            const v = initial[key];
            return (
              <label
                key={key}
                className={
                  "grid min-w-0 gap-1 text-sm " +
                  (["description", "pages"].includes(key)
                    ? "md:col-span-2"
                    : "")
                }
              >
                {label}
                {lists.has(key) || key === "description" ? (
                  <textarea
                    dir="auto"
                    className="textarea min-w-0 w-full"
                    rows={key === "pages" ? 4 : 2}
                    name={key}
                    defaultValue={Array.isArray(v) ? v.join("\n") : (v ?? "")}
                  />
                ) : (
                  <input
                    className="input min-w-0 w-full"
                    dir={
                      ["about", "contact", "latin", "locale"].includes(key)
                        ? "ltr"
                        : "auto"
                    }
                    name={key}
                    defaultValue={v ?? ""}
                  />
                )}
              </label>
            );
          })}
          {data.manage && (
            <button className="btn btn-primary">بازبینی اطلاعات</button>
          )}
        </fieldset>
      </form>
      {draft && (
        <div className="space-y-2 py-3">
          <p>
            نام‌های مشابه رقبا ·{" "}
            {ambiguous(draft)
              .map((x) => x.name)
              .join("، ") || "موردی پیدا نشد"}
          </p>
          <p>
            منبع همهٔ فیلدها تأیید مدیر پروژه است. تأیید می‌کنید این اطلاعات
            عمومی و نام‌ها درست‌اند؟
          </p>
          <button
            disabled={save.isPending}
            onClick={() => save.mutate(draft)}
            className="btn btn-primary"
          >
            {save.isPending ? "در حال ذخیره…" : "تأیید و ذخیرهٔ نسخه"}
          </button>
        </div>
      )}
      {(invalid || save.isError) && (
        <p role="alert">
          {invalid ||
            "ذخیره نشد. نشانی عمومی همان دامنه و نسخهٔ پروفایل را بررسی و صفحه را تازه کنید."}
        </p>
      )}
    </details>
  );
}
