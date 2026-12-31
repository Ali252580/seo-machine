import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import { changeTicket, changeLimit } from "@/serverFunctions/customerOps";
import {
  categories,
  statuses,
  ticketTarget,
  ticketSchema,
  capSchema,
  capKey,
  type Cap,
  type Ticket,
} from "@/shared/customerOps";
import { date } from "./format";
type Props = { data: DirectoryResult; refresh: () => void };
const label = (dict: Record<string, string>, key: string) => dict[key] ?? key;
const reason = (
  <input
    name="reason"
    className="input w-full"
    required
    minLength={3}
    maxLength={240}
    placeholder="دلیل یا یادداشت داخلی، بدون اطلاعات محرمانه"
    aria-label="یادداشت داخلی"
  />
);
export function Cases({
  data,
  customer,
  refresh,
}: Props & { customer: string }) {
  const [edit, setEdit] = useState("");
  const [error, setError] = useState(false);
  const save = useMutation({
    mutationFn: (entry: Ticket) => changeTicket({ data: entry }),
    onSuccess: () => {
      setEdit("");
      refresh();
    },
  });
  const row = data.ops?.tickets.find((c) => c.id === edit);
  function open(id: string) {
    setEdit(id);
    setError(false);
    save.reset();
  }
  return (
    <div className="space-y-3 pb-4 border-b border-base-300">
      <div className="flex items-center justify-between">
        <strong>پرونده‌های پشتیبانی</strong>
        <button
          className="btn btn-primary btn-sm"
          disabled={!!edit}
          onClick={() => open(crypto.randomUUID())}
        >
          پیگیری جدید
        </button>
      </div>
      {data.ops?.tickets.map((c) => (
        <article className="rounded-xl bg-base-200 p-3 space-y-2" key={c.id}>
          <strong>
            {label(categories, c.category)} · {label(statuses, c.status)}
          </strong>{" "}
          · {ticketTarget(c)} · {date(c.updated)} ·{" "}
          {data.agents.find((a) => a.id === c.assigned)?.name ?? "مسئول قبلی"}{" "}
          <bdi>{c.reference}</bdi>
          {data.ops?.notes
            .filter((n) => n.action === "case:" + c.id)
            .map((n, i) => (
              <p key={i} className="text-xs">
                {date(n.at)} ·{" "}
                {data.agents.find((a) => a.id === n.actor)?.name ?? "مدیر"} ·{" "}
                {label(statuses, n.status)} · {n.reason}
              </p>
            ))}
          <button
            className="btn btn-sm"
            disabled={!!edit}
            onClick={() => open(c.id)}
          >
            ثبت پیگیری
          </button>
        </article>
      ))}
      {edit && (
        <form
          key={edit}
          className="grid gap-3 p-3 bg-base-200 rounded-xl"
          onSubmit={(e) => {
            e.preventDefault();
            const result = ticketSchema.safeParse({
              ...Object.fromEntries(new FormData(e.currentTarget)),
              id: edit,
              customer,
              version: row?.version ?? 0,
            });
            setError(!result.success);
            if (result.success && !save.isPending) save.mutate(result.data);
          }}
        >
          <p>
            این یادداشت در پنل مدیریت ثبت می‌شود. برای کاربر پیامی ارسال
            نمی‌شود.
          </p>
          <div className="flex flex-wrap gap-3">
            <label>
              اولویت
              <select
                className="select"
                name="priority"
                defaultValue={row?.priority ?? "normal"}
              >
                <option value="normal">عادی</option>
                <option value="high">فوری</option>
              </select>
            </label>
            <label>
              مهلت پیگیری به وقت تهران
              <input
                className="input"
                type="date"
                name="dueDate"
                defaultValue={row?.dueDate ?? ""}
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              className="select w-auto"
              aria-label="موضوع"
              name="category"
              defaultValue={row?.category}
            >
              {Object.entries(categories).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <select
              className="select w-auto"
              aria-label="وضعیت پیگیری"
              name="status"
              defaultValue={row?.status}
            >
              {Object.entries(statuses).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <select
              required
              className="select w-auto"
              aria-label="مسئول"
              name="assigned"
              defaultValue={row?.assigned ?? ""}
            >
              <option value="">انتخاب مسئول</option>
              {data.agents.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.name} · {a.email}
                </option>
              ))}
            </select>
          </div>
          <input
            className="input"
            name="reference"
            defaultValue={row?.reference}
            placeholder="شناسهٔ اجرا یا خطا (اختیاری)"
            maxLength={128}
          />
          {reason}
          <div className="flex gap-2">
            <button
              className="btn btn-primary btn-sm"
              disabled={save.isPending}
            >
              ذخیرهٔ پیگیری
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={save.isPending}
              onClick={() => open("")}
            >
              انصراف
            </button>
          </div>
          {(save.isError || error) && (
            <p role="alert">
              ثبت نشد. شناسه، یادداشت و نسخهٔ پرونده را بررسی کنید.
            </p>
          )}
        </form>
      )}
      {save.isSuccess && <p role="status">پیگیری ذخیره شد.</p>}
    </div>
  );
}
export function Limits({ data, refresh }: Props) {
  const [editing, setEditing] = useState("");
  const [invalid, setInvalid] = useState(false);
  const save = useMutation({
    mutationFn: (entry: Cap) => changeLimit({ data: entry }),
    onSuccess: () => {
      setEditing("");
      refresh();
    },
  });
  const ops = data.ops;
  if (!ops) return null;
  return (
    <section className="bg-base-100 rounded-xl border border-base-300 p-4 space-y-3 text-sm">
      <strong>سقف ماهانهٔ مصرف از {date(ops.start)} · اعتبار</strong>
      <p>
        مبنای محاسبه ماه میلادی به وقت UTC است. صفر مصرف پولی را می‌بندد. برای
        حذف سقف، مبلغ را خالی بگذارید.
      </p>
      {data.workspaces.map((w) => {
        const org = w.id;
        const targets = [
          { scope: "org" as const, subject: org, name: "سازمان " + w.name },
          ...data.users
            .filter((u) => u.workspaces.some((m) => m.id === org))
            .map((u) => ({
              scope: "user" as const,
              subject: u.id,
              name: "کاربر " + u.email,
            })),
          ...data.projects
            .filter((p) => p.organizationId === org && !p.archivedAt)
            .map((p) => ({
              scope: "project" as const,
              subject: p.id,
              name: "پروژه " + (p.domain || p.name),
            })),
        ];
        return (
          <div key={org}>
            {targets.map(({ scope, subject, name }) => {
              const id = capKey({ org, scope, subject });
              const limit = ops.caps.find((c) => c.id === id)?.amount;
              const used = ops.spent
                .filter(
                  (s) =>
                    s.org === org &&
                    (scope === "org" ||
                      (scope === "user" && s.actor === subject) ||
                      (scope === "project" && s.project === subject)),
                )
                .reduce((n, s) => n + s.amount, 0);
              const ratio =
                limit === undefined
                  ? 0
                  : limit === 0
                    ? 100
                    : Math.floor((used * 100) / limit);
              return (
                <div key={id} className="py-2 border-t border-base-200">
                  <div className="flex gap-2 flex-wrap justify-between items-center">
                    <span>{name}</span>
                    <span
                      className={
                        ratio >= 90
                          ? "text-error"
                          : ratio >= 70
                            ? "text-warning"
                            : ""
                      }
                    >
                      {used.toLocaleString("fa-IR")}{" "}
                      {limit === undefined
                        ? "اعتبار · بدون سقف"
                        : "از " + limit.toLocaleString("fa-IR")}{" "}
                      {ratio >= 70 &&
                        (ratio >= 100 ? " · مسدود" : " · هشدار " + ratio + "٪")}
                    </span>
                    <button
                      className="btn btn-sm"
                      disabled={!!editing}
                      onClick={() => {
                        setEditing(id);
                        save.reset();
                        setInvalid(false);
                      }}
                    >
                      تنظیم سقف
                    </button>
                  </div>
                  {editing === id && (
                    <form
                      className="grid gap-2 mt-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const fields = new FormData(e.currentTarget);
                        const amount = fields.get("amount");
                        const parsed = capSchema.safeParse({
                          org,
                          scope,
                          subject,
                          amount: amount ? Number(amount) : null,
                          reason: fields.get("reason"),
                        });
                        setInvalid(!parsed.success);
                        if (
                          parsed.success &&
                          !save.isPending &&
                          window.confirm(
                            name +
                              " · سقف جدید " +
                              (parsed.data.amount ?? "بدون سقف") +
                              "؟",
                          )
                        )
                          save.mutate(parsed.data);
                      }}
                    >
                      <input
                        className="input"
                        name="amount"
                        type="number"
                        min={0}
                        step={1}
                        placeholder="بدون سقف"
                        defaultValue={limit}
                      />
                      {reason}
                      <div>
                        <button
                          className="btn btn-primary btn-sm"
                          disabled={save.isPending}
                        >
                          ثبت سقف
                        </button>
                        <button
                          disabled={save.isPending}
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setEditing("")}
                        >
                          انصراف
                        </button>
                      </div>
                      {(save.isError || invalid) && (
                        <p role="alert">ثبت نشد. دلیل و مبلغ را بررسی کنید.</p>
                      )}
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
      {save.isSuccess && <p role="status">سقف ثبت شد.</p>}
    </section>
  );
}
