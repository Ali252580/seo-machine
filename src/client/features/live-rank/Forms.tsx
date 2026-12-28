import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { targetSchema, belongsTo, type Target } from "@/shared/liveRank";

import { field, Place, values, num } from "./Place";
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
      setError("حداکثر ۱۵ عبارت و هر عبارت تا ۲۰۰ نویسه مجاز است.");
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
            defaultValue={initial?.depth ?? 10}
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
