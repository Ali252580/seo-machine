import { useMutation, useQuery } from "@tanstack/react-query";
import {
  checkAdminSeoSkillUpdates,
  getAdminSeoSkills,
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

  return (
    <details className="rounded-xl border border-base-300 p-4">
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
