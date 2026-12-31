import { formText } from "@/client/lib/formText";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import { teamCommand, teamLabels, type Command } from "@/shared/teamAdmin";
import { updateTeam } from "@/serverFunctions/teamAdmin";
import { date } from "./format";
const roles: Record<string, string> = {
  owner: "مالک",
  admin: "مدیر سازمان",
  member: "عضو",
};
type Draft = { command: Command; who: string; effect: string };
export function OrganizationTeam({
  data,
  refresh,
  account,
}: {
  data: DirectoryResult;
  refresh: () => void;
  account?: string;
}) {
  const { users, invites, transfer } = data;
  const org = data.workspaces[0].id;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reason, setReason] = useState("");
  const [invite, setInvite] = useState(false);
  const save = useMutation({
    mutationFn: (command: Command) => updateTeam({ data: command }),
    onSuccess: () => {
      setDraft(null);
      setReason("");
      setInvite(false);
      refresh();
    },
    onError: refresh,
  });
  function choose(command: Command, who: string, effect: string) {
    save.reset();
    setReason("");
    setDraft({ command, who, effect });
  }
  const source = users.find((u) => u.workspaces[0].role === "owner")?.id;
  const ready = teamCommand.safeParse({ ...draft?.command, reason });
  return (
    <section className="space-y-4 rounded-xl border border-base-300 p-4 bg-base-100 text-sm">
      <div className="flex items-center justify-between">
        <strong>اعضای سازمان ({users.length.toLocaleString("fa-IR")})</strong>
        <button
          className="btn btn-primary btn-sm"
          disabled={!!draft}
          onClick={() => setInvite(!invite)}
        >
          {invite ? "بستن فرم" : "دعوت عضو"}
        </button>
      </div>
      {invite && !draft && (
        <form
          className="flex gap-2 flex-wrap"
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            const email = formText(fields, "email").trim().toLowerCase();
            const role = fields.get("role") === "admin" ? "admin" : "member";
            choose(
              { org, op: "invite", email, role, reason: "" },
              email,
              "ایمیل دعوت با نقش " +
                roles[role] +
                " و اعتبار ۷ روز ارسال می‌شود.",
            );
          }}
        >
          <input
            className="input input-sm"
            type="email"
            name="email"
            aria-label="ایمیل دعوت"
            placeholder="ایمیل عضو جدید"
            required
            maxLength={254}
          />
          <select
            name="role"
            className="select select-sm w-auto"
            aria-label="نقش دعوت"
          >
            <option value="member">عضو</option>
            <option value="admin">مدیر سازمان</option>
          </select>
          <button className="btn btn-sm">بررسی دعوت</button>
        </form>
      )}
      <p className="text-xs">
        عضو به همهٔ پروژه‌های این سازمان دسترسی دارد. مدیر سازمان می‌تواند اعضا،
        پروژه‌ها و اتصال‌ها را مدیریت کند. اختیار مالی با مالک است.
      </p>
      {transfer && (
        <div className="alert alert-info">
          انتقال در انتظار پذیرش{" "}
          <bdi>{users.find((u) => u.id === transfer.uid)?.email}</bdi> تا{" "}
          {date(transfer.expires)}
          <button
            className="btn btn-sm"
            disabled={!!draft}
            onClick={() =>
              choose(
                { org, op: "withdraw", id: transfer.id, reason: "" },
                data.workspaces[0].name,
                "مالکیت فعلی حفظ می‌شود.",
              )
            }
          >
            لغو انتقال
          </button>
        </div>
      )}
      {users.map((u) => {
        const expected = u.workspaces[0].role;
        const base = { org, uid: u.id, reason: "" };
        return (
          <div
            key={u.id}
            className="flex flex-wrap gap-2 items-center border-t border-base-200 pt-2"
          >
            <a
              className="link flex-1 wrap-anywhere"
              href={"/admin/users/" + encodeURIComponent(u.id)}
            >
              {u.name} · <bdi>{u.email}</bdi>
            </a>
            <span className="badge badge-soft">
              {roles[expected] ?? expected}
            </span>
            {expected === "owner" && (
              <span className="text-xs">مالک محافظت‌شده</span>
            )}
            {!draft &&
              !transfer &&
              account !== u.id &&
              (expected === "member" || expected === "admin") && (
                <>
                  <button
                    className="btn btn-xs"
                    onClick={() =>
                      choose(
                        { ...base, expected, op: "change" },
                        u.email,
                        expected === "member"
                          ? "دسترسی مدیریت سازمان داده می‌شود."
                          : "نقش به عضو عادی تغییر می‌کند.",
                      )
                    }
                  >
                    تغییر نقش
                  </button>
                  {source && (
                    <button
                      className="btn btn-xs"
                      onClick={() =>
                        choose(
                          { ...base, expected, source, op: "transfer" },
                          u.email,
                          "عضو تا ۴۸ ساعت در تنظیمات سازمان فرصت پذیرش دارد. پس از پذیرش، اختیار مالی منتقل می‌شود و مالک قبلی مدیر سازمان خواهد شد.",
                        )
                      }
                    >
                      انتقال مالکیت
                    </button>
                  )}
                  <button
                    className="btn btn-xs btn-ghost text-error"
                    onClick={() =>
                      choose(
                        { ...base, expected, op: "remove" },
                        u.email,
                        "دسترسی این عضو فقط به همین سازمان قطع می‌شود. پروژه‌ها و حساب کاربری باقی می‌مانند.",
                      )
                    }
                  >
                    حذف عضویت
                  </button>
                </>
              )}
          </div>
        );
      })}
      <h3 className="font-bold">دعوت‌های در انتظار</h3>
      {!invites.length && <p>دعوت فعالی وجود ندارد.</p>}
      {invites.map((i) => (
        <div key={i.id} className="flex gap-2 flex-wrap">
          <bdi>{i.email}</bdi> · {roles[i.role ?? "member"]} · انقضا{" "}
          {date(i.expires)}
          <button
            className="btn btn-xs"
            disabled={!!draft}
            onClick={() =>
              choose(
                { org, op: "cancel", id: i.id, reason: "" },
                i.email,
                "لینک این دعوت غیرفعال می‌شود.",
              )
            }
          >
            لغو دعوت
          </button>
        </div>
      ))}
      {draft && (
        <form
          className="space-y-3 rounded-xl p-4 bg-base-200"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready.success && !save.isPending) save.mutate(ready.data);
          }}
        >
          <strong>
            {teamLabels[draft.command.op]} · <bdi>{draft.who}</bdi> ·{" "}
            {data.workspaces[0].name}
          </strong>
          <p className="break-all">
            شناسهٔ اکانت <bdi className="select-all">{org}</bdi>
            {"uid" in draft.command && (
              <>
                {" "}
                · شناسهٔ کاربر{" "}
                <bdi className="select-all">{draft.command.uid}</bdi>
              </>
            )}
          </p>
          <p>{draft.effect}</p>
          <input
            className="input w-full"
            aria-label="دلیل اقدام"
            placeholder="دلیل اقدام، بدون اطلاعات محرمانه"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            minLength={3}
            maxLength={240}
            required
          />
          <div className="flex gap-2">
            <button
              disabled={!ready.success || save.isPending}
              className="btn btn-sm btn-primary"
            >
              تأیید {teamLabels[draft.command.op]}
            </button>
            <button
              type="button"
              disabled={save.isPending}
              className="btn btn-sm"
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
      {save.isError && (
        <p role="alert">
          ثبت نشد. عضویت، دعوت تکراری، محدودیت ارسال و وضعیت فعلی را بررسی کنید.
        </p>
      )}
      {save.isSuccess && (
        <p role="status">
          {save.data.sent === false
            ? "دعوت ثبت شد ولی ایمیل ارسال نشد. پیکربندی ایمیل را بررسی کنید."
            : save.data.sent
              ? "ایمیل دعوت ارسال شد."
              : "تغییر ثبت شد."}
        </p>
      )}
    </section>
  );
}
