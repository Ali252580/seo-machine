import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { editProjectGuest } from "@/serverFunctions/projectGuest";
import { grantChange, type GrantChange } from "@/shared/projectGuest";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import { date } from "./format";

export function GuestAccess({
  data,
  project,
  refresh,
}: {
  data: DirectoryResult;
  project: string;
  refresh: () => void;
}) {
  const guests = data.guests.filter((g) => g.project === project);
  const [draft, setDraft] = useState<GrantChange | null>(null);
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState(false);
  const save = useMutation({
    mutationFn: (command: GrantChange) => editProjectGuest({ data: command }),
    onSuccess: () => {
      setDraft(null);
      setReason("");
      refresh();
    },
    onError: refresh,
  });
  const org = data.workspaces[0].id;
  const ready = grantChange.safeParse({ ...draft, reason });
  return (
    <details className="border-t border-base-300 pt-3" data-ph-mask="">
      <summary className="font-medium cursor-pointer">
        مهمان‌های پروژه ({guests.length.toLocaleString("fa-IR")})
      </summary>
      <p className="text-xs leading-6 my-2">
        فقط خلاصهٔ ممیزی و آمار رتبهٔ همین دامنه در صفحهٔ پروژه‌های مهمان نمایش
        داده می‌شود. حساب باید تأییدشده و خارج از این سازمان باشد. هر مهمان فقط
        یک مجوز فعال دارد. ایمیلی ارسال نمی‌شود.
      </p>
      {guests.map((g) => (
        <div key={g.id} className="flex items-center flex-wrap gap-2 my-2">
          <bdi>{g.email}</bdi> · تا {date(g.expires)}
          <button
            className="btn btn-xs btn-ghost text-error"
            disabled={!!draft}
            onClick={() => {
              save.reset();
              setDraft({ op: "revoke", org, project, id: g.id, reason: "" });
            }}
          >
            لغو دسترسی مهمان
          </button>
        </div>
      ))}
      {!draft ? (
        <form
          className="flex gap-2 flex-wrap"
          onSubmit={(e) => {
            e.preventDefault();
            save.reset();
            const fields = new FormData(e.currentTarget);
            const result = grantChange.safeParse({
              org,
              project,
              op: "share",
              email: fields.get("email"),
              days: Number(fields.get("days")),
              reason: "پیش‌نمایش",
            });
            setInvalid(!result.success);
            if (result.success) setDraft(result.data);
          }}
        >
          <input
            required
            name="email"
            type="email"
            maxLength={254}
            aria-label="ایمیل مهمان"
            placeholder="ایمیل مهمان"
            className="input input-sm min-w-40 flex-1"
          />
          <select
            name="days"
            defaultValue="7"
            className="select select-sm w-auto"
            aria-label="مدت دسترسی"
          >
            {[1, 7, 30, 90].map((d) => (
              <option key={d} value={d}>
                {d.toLocaleString("fa-IR")} روز
              </option>
            ))}
          </select>
          <button className="btn btn-sm btn-outline">بررسی دسترسی</button>
          {invalid && <span role="alert">ایمیل یا مدت نامعتبر است.</span>}
        </form>
      ) : (
        <form
          className="p-3 bg-base-200 rounded-xl space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready.success && !save.isPending) save.mutate(ready.data);
          }}
        >
          <p>
            {draft.op === "share"
              ? "مشاهدهٔ گزارش برای " +
                draft.days.toLocaleString("fa-IR") +
                " روز"
              : "لغو دسترسی"}{" "}
            ·{" "}
            <bdi>
              {draft.op === "share"
                ? draft.email
                : guests.find((g) => g.id === draft.id)?.email}
            </bdi>{" "}
            · <bdi>{data.projects.find((p) => p.id === project)?.domain}</bdi>
          </p>
          <input
            required
            minLength={3}
            maxLength={240}
            placeholder="دلیل اقدام"
            aria-label="دلیل دسترسی مهمان"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="input input-sm w-full"
          />
          <div className="flex gap-2">
            <button
              disabled={save.isPending || !ready.success}
              className="btn btn-sm btn-primary"
            >
              {draft.op === "share" ? "تأیید دسترسی مهمان" : "تأیید لغو دسترسی"}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={save.isPending}
              onClick={() => {
                save.reset();
                setDraft(null);
                setReason("");
              }}
            >
              انصراف
            </button>
          </div>
        </form>
      )}
      {save.isError && (
        <p role="alert">
          ثبت نشد. حساب، عضویت، محدودیت گزارش‌ها و مجوز فعال را بررسی کنید.
        </p>
      )}
      {save.isSuccess && <p role="status">تغییر دسترسی مهمان ثبت شد.</p>}
    </details>
  );
}
