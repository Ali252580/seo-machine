import { reliableSections } from "@/shared/siteProfile";
import { formText } from "@/client/lib/formText";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  getProjectContext,
  initializeProjectContext,
} from "@/serverFunctions/projectContext";
import {
  projectContextQueryKey,
  useContextUpdate,
  type ProjectContextData,
} from "../projects/project-context/shared";
import {
  PROJECT_CONTEXT_SECTION_KEYS as keys,
  PROSE_MAX_CHARS,
} from "@/types/schemas/projectContext";

const labels = {
  business_overview: "کسب‌وکار، مخاطب و بازار",
  current_goal: "هدف و اقدام دلخواه مشتری",
  positioning: "تمایز و شواهد برند",
  writing_preferences: "لحن، سبک و محدودیت‌ها",
};

export function useBrandBrain(projectId: string) {
  return useQuery({
    queryKey: projectContextQueryKey(projectId),
    queryFn: async () => {
      const data = { projectId };
      const current = await getProjectContext({ data });
      if (!current.missingSections.length) return current;
      return initializeProjectContext({ data }).catch(() => current);
    },
    retry: false,
  });
}

export function brainNotes(brain?: ProjectContextData) {
  return keys.flatMap((key) => {
    const row = reliableSections(brain?.sections ?? [], brain?.profile).find(
      (s) => s.key === key,
    );
    return row?.content.trim()
      ? [
          labels[key] +
            " · " +
            (row.updatedBy === "user" ? "ثبت کاربر" : "پیشنهادی") +
            " · " +
            row.content.trim().slice(0, 1000),
        ]
      : [];
  });
}

export function BrandBrain({
  projectId,
  brain,
  busy,
}: {
  projectId: string;
  brain: ReturnType<typeof useBrandBrain>;
  busy?: boolean;
}) {
  const save = useContextUpdate(projectId);
  const [editing, setEditing] = useState(false);
  const sections = brain.data?.sections ?? [];
  const value = (key: string) =>
    sections.find((s) => s.key === key)?.content ?? "";
  const count = keys.filter((k) => value(k).trim()).length;
  return (
    <section className="rounded-xl border border-base-300 bg-base-100 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>۱ · شناخت‌نامهٔ پروژه</strong>
        {brain.isPending ? (
          <span role="status">در حال شناخت سایت…</span>
        ) : brain.isError ? (
          <button className="btn btn-sm" onClick={() => void brain.refetch()}>
            دریافت دوباره
          </button>
        ) : (
          <button
            className="btn btn-sm btn-outline"
            disabled={busy || save.isPending}
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? "بستن" : count ? "بازبینی و ویرایش" : "تکمیل اطلاعات"}
          </button>
        )}
      </div>
      {brain.data && (
        <>
          <p className="mt-2 line-clamp-2 leading-6">
            {value("business_overview").replace(
              /\(inferred\)/gi,
              "(برداشت اولیه)",
            ) || "برای طرح دقیق‌تر، کسب‌وکار و مخاطب را معرفی کنید."}
          </p>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-base-content/75">
            <span>
              {count.toLocaleString("fa-IR")} از ۴ بخش{" "}
              {sections.some((s) => s.updatedBy !== "user")
                ? "· پیشنهادهای سایت نیاز به بازبینی دارند"
                : ""}
            </span>
            <Link
              to="/p/$projectId/context"
              params={{ projectId }}
              className="link link-primary"
            >
              رقبا و صفحات مهم
            </Link>
          </div>
          {editing && (
            <form
              className="mt-3 grid gap-3 lg:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const updates = keys
                  .map((section) => ({
                    section,
                    content: formText(form, section).trim(),
                  }))
                  .filter((u) => u.content !== value(u.section).trim());
                if (updates.length)
                  save.mutate(updates, { onSuccess: () => setEditing(false) });
                else setEditing(false);
              }}
            >
              {keys.map((key) => (
                <label key={key}>
                  {labels[key]}
                  <textarea
                    name={key}
                    className="textarea mt-1 w-full"
                    rows={4}
                    maxLength={PROSE_MAX_CHARS}
                    defaultValue={value(key)}
                    disabled={busy || save.isPending}
                  />
                </label>
              ))}
              <button
                className="btn btn-primary btn-sm w-fit"
                disabled={busy || save.isPending}
              >
                ذخیره برای این پروژه
              </button>
            </form>
          )}
        </>
      )}
      {brain.isError && (
        <p role="alert">
          شناخت‌نامه در دسترس نیست. پیش از نگارش دوباره تلاش کنید.
        </p>
      )}
    </section>
  );
}
