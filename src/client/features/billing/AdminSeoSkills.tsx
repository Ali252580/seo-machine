import { formText } from "@/client/lib/formText";
import { reasonSchema } from "@/shared/adminActions";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  checkAdminSeoSkillUpdates,
  getAdminSeoSkills,
  saveAdminSeoSkill,
  previewAdminSeoSkill,
} from "@/serverFunctions/admin-billing";

export function AdminSeoSkills() {
  const skills = useQuery({
    queryKey: ["admin-seo-skills"],
    queryFn: () => getAdminSeoSkills(),
    retry: false,
  });
  const updates = useMutation({
    mutationFn: () => checkAdminSeoSkillUpdates(),
  });
  const comparison = updates.data;
  const [reason, setReason] = useState("");
  const [draft, setDraft] = useState({ name: "", description: "", body: "" });
  const [sourceUrl, setSourceUrl] = useState("");
  const preview = useMutation({
    mutationFn: (source: { url: string } | { text: string }) =>
      previewAdminSeoSkill({ data: source }),
    onSuccess: setDraft,
  });
  const save = useMutation({
    mutationFn: (skill: { name: string; description: string; body: string }) =>
      saveAdminSeoSkill({ data: { ...skill, reason } }),
    onSuccess: () => {
      setReason("");
      return skills.refetch();
    },
  });

  return (
    <details open className="rounded-xl border border-base-300 p-4 bg-base-100">
      <summary className="cursor-pointer font-semibold">
        مهارت‌های سئو و نسخهٔ منابع
      </summary>
      <div className="mt-4 space-y-3">
        {skills.isPending && <p role="status">در حال دریافت مهارت‌ها…</p>}
        {skills.isError && <p role="alert">فهرست مهارت‌ها دریافت نشد.</p>}
        {skills.data && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {skills.data.map(({ name, description }) => (
              <li
                key={name}
                dir="ltr"
                className="rounded-lg border border-base-300 p-3 text-sm"
              >
                <strong>{name}</strong>
                <p className="mt-1 text-base-content/70">{description}</p>
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-2 border-t border-base-300 pt-3">
          <label className="grid gap-1 text-sm">
            لینک فایل SKILL.md در GitHub
            <input
              type="url"
              dir="ltr"
              className="input w-full"
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={!sourceUrl.trim() || preview.isPending}
            onClick={() => preview.mutate({ url: sourceUrl.trim() })}
          >
            دریافت از GitHub
          </button>
          <label className="grid gap-1 text-sm">
            یا فایل SKILL.md را انتخاب کنید
            <input
              type="file"
              accept=".md,text/markdown"
              className="file-input max-w-full"
              disabled={preview.isPending}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file)
                  void file
                    .slice(0, 12001)
                    .text()
                    .then((text) => preview.mutate({ text }));
              }}
            />
          </label>
          {preview.isPending && <p role="status">در حال خواندن مهارت…</p>}
          {preview.isError && (
            <p role="alert">فایل دریافت نشد یا قالب و اندازهٔ آن معتبر نیست.</p>
          )}
        </div>
        <form
          className="space-y-2 border-t border-base-300 pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            if (!reasonSchema.safeParse(reason).success) return;
            save.mutate({
              name: formText(fields, "name").trim(),
              description: formText(fields, "description"),
              body: formText(fields, "body"),
            });
          }}
        >
          <h3 className="font-medium">افزودن یا به‌روزرسانی مهارت</h3>
          <p className="text-sm">
            ذخیره، مهارت را فعال می‌کند. برای به‌روزرسانی، شناسهٔ قبلی را وارد
            کنید.
          </p>
          <label className="grid gap-1 text-sm">
            شناسه
            <input
              className="input w-full"
              dir="ltr"
              name="name"
              value={draft.name}
              onChange={(event) =>
                setDraft({ ...draft, name: event.target.value })
              }
              list="seo-skill-names"
              required
            />
          </label>
          <datalist id="seo-skill-names">
            {skills.data?.map(({ name }) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <label className="grid gap-1 text-sm">
            شرح کاربرد
            <input
              className="input w-full"
              name="description"
              value={draft.description}
              onChange={(event) =>
                setDraft({ ...draft, description: event.target.value })
              }
              required
              minLength={10}
              maxLength={500}
            />
          </label>
          <label className="grid gap-1 text-sm">
            دستورالعمل مهارت
            <textarea
              className="textarea w-full"
              dir="auto"
              name="body"
              value={draft.body}
              onChange={(event) =>
                setDraft({ ...draft, body: event.target.value })
              }
              required
              rows={6}
              minLength={30}
              maxLength={8000}
            />
          </label>
          <input
            aria-label="دلیل تغییر"
            className="input input-sm w-full"
            placeholder="دلیل تغییر (حداقل ۳ حرف، بدون اطلاعات محرمانه)"
            required
            maxLength={240}
            value={reason}
            disabled={save.isPending}
            onChange={(e) => setReason(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={save.isPending || !reasonSchema.safeParse(reason).success}
          >
            {save.isPending ? "در حال ذخیره…" : "ذخیره و فعال‌سازی"}
          </button>
          {save.isSuccess && <p role="status">مهارت فعال شد.</p>}
          {save.isError && <p role="alert">ذخیرهٔ مهارت انجام نشد.</p>}
        </form>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={updates.isPending}
          onClick={() => updates.mutate()}
        >
          {updates.isPending ? "در حال بررسی…" : "بررسی نسخهٔ منبع GitHub"}
        </button>
        {updates.isError && (
          <p role="alert">دریافت نسخهٔ منبع از GitHub انجام نشد.</p>
        )}
        {comparison && (
          <p role="status">
            {comparison.sha === comparison.reference
              ? "نسخهٔ مخزن منبع با نسخهٔ مرجع یکسان است."
              : "مخزن منبع تغییر کرده است. تغییرات را قبل از به‌روزرسانی مهارت بازبینی کنید."}{" "}
            <a
              className="link"
              href={`https://github.com/coreyhaines31/marketingskills/compare/${comparison.reference}...${comparison.sha}`}
              target="_blank"
              rel="noreferrer"
            >
              مقایسه در GitHub
            </a>
          </p>
        )}
      </div>
    </details>
  );
}
