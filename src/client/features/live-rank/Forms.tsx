import { useState, type FormEvent } from "react";
import { ArrowUpLeft, Check, Plus } from "lucide-react";
import {
  targetSchema,
  belongsTo,
  measure,
  observationSchema,
  type Target,
  type Run,
  type Observation,
} from "@/shared/liveRank";

import { field, Place, values, panel, devices, num } from "./Place";
export { devices, num } from "./Place";
type Props = {
  busy: boolean;
  start: (t: Target, extra: string[]) => void;
  initial?: Target;
  edit?: boolean;
  domain: string;
  country: string;
  language: string;
};
export function NewCheck({
  domain,
  country,
  language,
  busy,
  start,
  initial,
  edit,
}: Props) {
  const [mode, setMode] = useState<string>(initial?.mode ?? "subdomains");
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    const { text, place } = values(event);
    const queries = [
      ...new Set(
        text("query")
          .split(/\r?\n/)
          .filter((q) => q.trim()),
      ),
    ];
    if (
      queries.length > 15 ||
      queries.some((q) => !targetSchema.shape.query.safeParse(q).success)
    ) {
      setError("حداکثر ۱۵ عبارت و هر عبارت تا ۲۲۰ نویسه مجاز است.");
      return;
    }
    const parsed = targetSchema.safeParse({
      ...place,
      query: queries[0],
      target: text("target").trim(),
      mode,
      depth: Number(text("depth")),
      locale: text("locale"),
    });
    if (!parsed.success || !belongsTo(domain, parsed.data)) {
      setError(
        "عبارت، زبان و نشانی را بررسی کنید. هدف باید متعلق به همین سایت باشد.",
      );
      return;
    }
    setError("");
    start(parsed.data, queries.slice(1));
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="form-control">
        <label className="label" htmlFor="live-queries">
          <span className="label-text font-medium">کلمات کلیدی</span>
        </label>
        <textarea
          required
          name="query"
          id="live-queries"
          className="textarea textarea-bordered w-full"
          rows={3}
          dir="auto"
          defaultValue={edit ? initial?.query : ""}
          placeholder="هر عبارت در یک خط، حداکثر ۱۵ عبارت"
        />
      </div>
      <div className="grid gap-3 md:grid-cols-12">
        <label className="md:col-span-5">
          نوع هدف
          <select
            className="select select-bordered w-full mt-1"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="subdomains">دامنه و زیردامنه‌ها</option>
            <option value="domain">فقط همین دامنه</option>
            <option value="exact">نشانی دقیق صفحه</option>
          </select>
        </label>
        <label className="md:col-span-7">
          هدف
          <input
            key={mode}
            required
            maxLength={2048}
            name="target"
            className={field}
            dir="ltr"
            defaultValue={
              initial?.mode === mode
                ? initial.target
                : mode === "exact"
                  ? "https://" + domain + "/"
                  : domain
            }
          />
        </label>
      </div>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3">
        <Place
          initial={
            initial ?? {
              country,
              city: country === "IR" ? "تهران" : "",
              device: "mobile",
            }
          }
        />
        <label>
          زبان جست‌وجو
          <input
            className={field}
            required
            name="locale"
            dir="ltr"
            placeholder="fa-IR"
            defaultValue={
              initial?.locale ?? (language === "fa" ? "fa-IR" : language)
            }
          />
        </label>
        <label>
          عمق بررسی
          <select
            name="depth"
            className="select select-bordered w-full mt-1"
            defaultValue={initial?.depth ?? 30}
          >
            {[10, 30, 50, 100].map((n) => (
              <option key={n} value={n}>
                {num(n)} نتیجه
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <button disabled={busy} className="btn btn-primary">
        <Plus size={16} />
        شروع بررسی
      </button>
    </form>
  );
}
export function ObservationForm({
  run,
  busy,
  save,
  cancel,
  close,
}: {
  run: Run;
  busy: boolean;
  save: (o: Observation) => void;
  cancel: () => void;
  close: () => void;
}) {
  const t = run.target;
  const [kind, setKind] = useState("found");
  const [error, setError] = useState("");
  const search = new URL("https://www.google.com/search");
  search.searchParams.set("q", t.query);
  search.searchParams.set("hl", t.locale.split("-")[0]);
  search.searchParams.set("gl", t.country);
  function submit(e: FormEvent<HTMLFormElement>) {
    const { text, place } = values(e);
    const items = text("links")
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean)
      .map((url, i) => ({ type: "organic", position: i + 1, url }));
    const count = kind === "list" ? items.length : Number(text("count"));
    const parsed = observationSchema.safeParse({
      ...place,
      confirmed: text("confirmed") === "on",
      count,
      observedAt: new Date().toISOString(),
      evidence: {
        kind,
        items,
        url: text("url").trim(),
        position: Number(text("rank")),
      },
    });
    if (!parsed.success) {
      setError(
        "تعداد و رتبه را بررسی کنید و نشانی کامل را با https یا http وارد کنید.",
      );
      return;
    }
    try {
      measure(t, parsed.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "اطلاعات نامعتبر است.");
      return;
    }
    setError("");
    save(parsed.data);
  }
  return (
    <form className={panel + " border-primary/40"} onSubmit={submit}>
      <div className="flex items-start gap-3 justify-between flex-wrap">
        <div className="min-w-0">
          <span className="badge badge-primary badge-outline">
            منتظر مشاهده
          </span>
          <h2 className="text-lg font-bold my-2 break-words">{t.query}</h2>
          <p className="break-all">
            <bdi>{t.target}</bdi> · {t.city} · {t.country} · {devices[t.device]}{" "}
            · {t.locale} · {num(t.depth)} نتیجه
          </p>
        </div>
        <a
          className="btn btn-primary"
          target="_blank"
          rel="noreferrer"
          href={search.href}
        >
          باز کردن گوگل <ArrowUpLeft size={17} />
        </a>
      </div>
      <p className="leading-7">
        روی دستگاه موردنظر جست‌وجو را باز کنید. از اولین نتیجهٔ عادی بشمارید و
        تبلیغ، نقشه و پاسخ هوش مصنوعی را کنار بگذارید. لینک جست‌وجو شهر یا
        دستگاه را تغییر نمی‌دهد.
      </p>
      <fieldset>
        <legend className="font-bold mb-2">
          شرایط واقعی مشاهده · به گزارش شما
        </legend>
        <div className="grid sm:grid-cols-3 gap-3">
          <Place initial={t} />
        </div>
      </fieldset>
      <div className="flex gap-2 flex-wrap">
        {[
          ["found", "سایت را دیدم"],
          ["missing", "پیدا نکردم"],
          ["list", "فهرست لینک‌ها"],
        ].map(([k, label]) => (
          <button
            type="button"
            className={
              "btn btn-sm " +
              (kind === k ? "btn-primary" : "btn-ghost border-base-300")
            }
            key={k}
            aria-pressed={kind === k}
            onClick={() => {
              setKind(k);
              setError("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {kind === "list" ? (
        <label className="block">
          هر نتیجهٔ ارگانیک در یک خط، به ترتیب از رتبهٔ یک
          <textarea
            dir="ltr"
            name="links"
            className="textarea textarea-bordered mt-2 w-full h-36"
            required
            maxLength={205000}
            placeholder="https://example.com/"
          />
        </label>
      ) : (
        <div className="grid gap-3 md:grid-cols-4">
          <label>
            تعداد واقعاً دیده‌شده
            <input
              type="number"
              name="count"
              required
              min={1}
              max={t.depth}
              className={field}
            />
          </label>
          {kind === "found" && (
            <>
              <label>
                رتبهٔ ارگانیک
                <input
                  name="rank"
                  type="number"
                  required
                  min={1}
                  max={t.depth}
                  className={field}
                />
              </label>
              <label className="md:col-span-2">
                نشانی نتیجه
                <input
                  dir="ltr"
                  type="url"
                  required
                  name="url"
                  maxLength={2048}
                  placeholder="https://"
                  className={field}
                />
              </label>
            </>
          )}
        </div>
      )}
      <label className="flex items-center gap-2 leading-6">
        <input
          type="checkbox"
          name="confirmed"
          key={kind}
          required
          className="checkbox checkbox-sm checkbox-primary"
        />
        این نتایج را همین حالا در شرایط بالا دیدم و تأیید می‌کنم.
      </label>
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <div className="flex gap-2 flex-wrap">
        <button disabled={busy} className="btn btn-primary">
          <Check size={16} />
          ثبت مشاهده
        </button>
        <button
          type="button"
          disabled={busy}
          className="btn btn-ghost"
          onClick={close}
        >
          ادامه در فرصت بعد
        </button>
        <button
          type="button"
          disabled={busy}
          className="btn btn-ghost text-error"
          onClick={cancel}
        >
          لغو این بررسی
        </button>
      </div>
    </form>
  );
}
