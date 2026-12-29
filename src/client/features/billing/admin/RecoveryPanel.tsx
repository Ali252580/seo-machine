import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { hasOrgPermission } from "@/lib/org-permissions";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import { recoverySchema, type Recovery } from "@/shared/recovery";
import { changeRecovery } from "@/serverFunctions/recovery";

const time = (s: string) =>
  new Date(s).toLocaleString("fa-IR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const num = (n: number) => n.toLocaleString("fa-IR");
export function Reconciliation({
  ledger: l,
}: {
  ledger: DirectoryResult["ledger"];
}) {
  return (
    <section className="rounded-xl border border-base-300 p-4 text-sm space-y-2">
      <strong>تطبیق کیف پول · سوابق سازمان</strong>
      {l ? (
        <>
          <p>
            شارژ ثبت‌شده {num(l.credits)} · مصرف ثبت‌شده {num(l.debits)} ·
            موجودی فعلی {num(l.balance)} اعتبار
          </p>
          {l.opening === null ||
          l.expected === null ||
          l.difference === null ? (
            <p className="text-warning">
              برای تعیین ماندهٔ شروع، سابقهٔ قابل اتکا در دسترس نیست. تطبیق
              انجام نشد.
            </p>
          ) : (
            <>
              <p>
                ماندهٔ شروع {num(l.opening)} اعتبار ·{" "}
                {l.source === "recorded"
                  ? "ثبت‌شده هنگام ایجاد کیف پول"
                  : l.source === "debit" && l.firstDebit
                    ? "برآورد از اولین برداشت در " +
                      time(l.firstDebit) +
                      " با کسر شارژهای قبلی"
                    : l.source === "standard"
                      ? "بر مبنای اعتبار پیش‌فرض کیف پول‌های قدیمی بدون تراکنش مالی"
                      : "بر اساس تاریخچهٔ نخستین شارژ"}
              </p>
              <p className={l.difference ? "text-warning" : "text-success"}>
                ماندهٔ محاسبه‌شده {num(l.expected)} اعتبار ·{" "}
                {l.difference
                  ? "اختلاف " + num(l.difference) + " اعتبار"
                  : l.source === "standard"
                    ? "مطابق با اعتبار پیش‌فرض"
                    : "مطابق با سوابق"}
              </p>
              {l.source === "debit" && (
                <p>مصرف پیش از اولین برداشت ثبت‌شده قابل تفکیک نیست.</p>
              )}
              {!!l.difference && <p>موجودی خودکار تغییر نمی‌کند.</p>}
            </>
          )}
        </>
      ) : (
        <p>ماندهٔ ثبت‌شده‌ای برای مقایسه وجود ندارد.</p>
      )}
    </section>
  );
}

export function RecoveryPanel({
  data,
  refresh,
}: {
  data: DirectoryResult;
  refresh: () => void;
}) {
  const [draft, setDraft] = useState<Recovery | null>(null);
  const [message, setMessage] = useState("");
  const save = useMutation({
    mutationFn: (command: Recovery) => changeRecovery({ data: command }),
    onSuccess: (_, cmd) => {
      setDraft(null);
      setMessage(
        cmd.kind === "logout"
          ? "نشست‌های انتخابی بسته شدند."
          : "درخواست درون‌برنامه‌ای ثبت شد.",
      );
      refresh();
    },
    onError: () => refresh(),
  });
  const u = data.users[0];
  const logins = data.logins;
  if (!u || !logins || u.liveRankAdmin) return null;
  const begin = (cmd: Recovery) => {
    save.reset();
    setMessage("");
    setDraft(cmd);
  };
  const logout = (ids: string[]) =>
    begin({ kind: "logout", target: u.id, reason: "", ids });
  const ready = recoverySchema.safeParse(draft);
  const links = data.projects.filter(
    (p) =>
      p.domain?.trim() &&
      !p.archivedAt &&
      u.emailVerified &&
      u.workspaces.some(
        (w) =>
          w.id === p.organizationId &&
          hasOrgPermission(w.role, { integration: ["manage"] }),
      ),
  );
  return (
    <section
      className="mb-5 space-y-3 border-b border-base-300 pb-4"
      data-ph-mask=""
    >
      <h3 className="font-bold">
        نشست‌های فعال برنامه · {num(logins.rows.length)}
        {logins.more && " یا بیشتر"}
      </h3>
      {logins.more && <p>۱۰ نشست تازه‌تر نمایش داده می‌شود.</p>}
      {!logins.rows.length && <p>نشست فعالی ثبت نشده است.</p>}
      <fieldset disabled={!!draft || save.isPending} className="space-y-2">
        {logins.rows.map((row) => (
          <div
            key={row.id}
            className="flex items-center justify-between flex-wrap gap-2"
          >
            <span>
              ورود {time(row.created)}{" "}
              <small className="block text-base-content/65">
                انقضا {time(row.expires)}
              </small>
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => logout([row.id])}
            >
              پایان نشست
            </button>
          </div>
        ))}
        {logins.rows.length > 1 && (
          <button
            type="button"
            className="btn btn-sm btn-ghost text-error"
            onClick={() => logout(logins.rows.map((r) => r.id))}
          >
            پایان نشست‌های نمایش‌داده‌شده
          </button>
        )}
        {!!links.length && (
          <h3 className="pt-3 font-bold">درخواست بررسی اتصال گوگل</h3>
        )}
        {links.map((p) => (
          <div
            key={p.id}
            className="flex justify-between gap-2 items-center flex-wrap"
          >
            <bdi>{p.domain}</bdi>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() =>
                begin({
                  kind: "reconnect",
                  project: p.id,
                  org: p.organizationId,
                  target: u.id,
                  domain: p.domain ?? "",
                  reason: "",
                })
              }
            >
              بررسی درخواست اتصال مجدد
            </button>
          </div>
        ))}
      </fieldset>
      {draft && (
        <form
          className="grid gap-3 p-3 rounded-xl bg-base-200"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready.success && !save.isPending) save.mutate(ready.data);
          }}
        >
          <bdi>{u.email}</bdi>
          {draft.kind === "logout" ? (
            <p>
              خروج از {num(draft.ids.length)} نشست برنامه. ورود دوباره لازم است.
              اتصال گوگل و کلیدهای API لغو نمی‌شوند.
            </p>
          ) : (
            <p>
              یادآوری بررسی اتصال <bdi>{draft.domain}</bdi> تا ۷ روز در صفحهٔ
              پروژه‌های همین کاربر نمایش داده می‌شود. ایمیلی ارسال نمی‌شود و
              اتصال تغییر نمی‌کند.
            </p>
          )}
          <input
            required
            minLength={3}
            maxLength={240}
            placeholder="دلیل داخلی، بدون اطلاعات محرمانه"
            aria-label="دلیل اقدام پشتیبانی"
            className="input w-full"
            value={draft.reason}
            onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
          />
          <div className="flex gap-2">
            <button
              className="btn btn-sm btn-primary"
              disabled={!ready.success || save.isPending}
            >
              {draft.kind === "logout" ? "تأیید خروج" : "ثبت یادآوری"}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={save.isPending}
              onClick={() => {
                setDraft(null);
                save.reset();
              }}
            >
              انصراف
            </button>
          </div>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      {save.isError && (
        <p role="alert">
          ثبت نشد. نشست‌ها، مجوز کاربر یا درخواست تکراری در هفتهٔ اخیر را بررسی
          کنید.
        </p>
      )}
    </section>
  );
}
