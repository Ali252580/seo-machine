import { useState } from "react";
import { CalendarClock, ChevronDown, Pin } from "lucide-react";
import { selectPages } from "@/shared/speed/monitor";
import { listDevices, schedule, type Schedule } from "@/shared/speed/model";
import { address, fa, when, type View } from "./format";
const weekdays = [
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
  "شنبه",
];
const reasons = {
  gsc: "سرچ کنسول",
  pin: "سنجاق‌شده",
  audit: "نمونهٔ ممیزی",
  key: "صفحهٔ کلیدی",
  home: "صفحهٔ اصلی",
};
export function Weekly({ r, send, busy }: View) {
  const [draft, set] = useState<Schedule>(r.schedule);
  const [accepted, accept] = useState(false);
  const [pin, setPin] = useState("");
  const selected = selectPages(r.pages, draft);
  const n = selected.length * listDevices(draft.mode).length;
  const max = r.enabled ? 2 * draft.count * listDevices(draft.mode).length : 0;
  const patch = (data: Partial<Schedule>) => {
    set({ ...draft, ...data });
    accept(false);
  };
  const valid =
    schedule.safeParse(draft).success &&
    draft.pins.every((id) => r.pages.some((p) => p.id === id));
  return (
    <details className="sp-box sp-week">
      <summary>
        <CalendarClock size={19} aria-hidden />
        <strong>پایش هفتگی</strong>
        <span className="sp-muted">
          {r.schedule.enabled ? "فعال" : "خاموش"}
        </span>
        <ChevronDown size={18} aria-hidden />
      </summary>
      <div className="sp-flex sp-muted">
        <span>نوبت قبلی · {when(r.weekly?.at)}</span>
        <span>
          نوبت بعد به وقت تهران · {r.next ? when(r.next) : "زمان‌بندی نشده"}
        </span>
      </div>
      <p className="sp-note">
        {r.interval >= 1440
          ? "زمان‌بند فعلی روزی یک بار بررسی می‌کند. اجرا در اولین نوبت پس از ساعت انتخابی است. تأیید افت ممکن است تا روز بعد طول بکشد."
          : "فاصلهٔ تنظیم‌شده برای بررسی صف " +
            fa(r.interval) +
            " دقیقه است. ساعت اجرا تقریبی است."}
      </p>
      {!r.canManage ? (
        <p>فقط مدیر پروژه می‌تواند زمان‌بندی را تغییر دهد.</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send({
              op: "settings",
              settings: draft,
              selection: selected.map((x) => x.id),
              consent: accepted,
            });
          }}
        >
          <label className="sp-check">
            <input
              className="toggle toggle-primary"
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => {
                patch({ enabled: e.target.checked });
                if (e.target.checked && r.connected && !r.previewAt)
                  send({ op: "preview" });
              }}
            />
            پایش هفتگی فعال باشد
          </label>
          {draft.enabled && (
            <>
              <div className="sp-form">
                <label>
                  روز هفته
                  <select
                    className="select"
                    value={draft.day}
                    onChange={(e) => patch({ day: +e.target.value })}
                  >
                    {weekdays.map((d, i) => (
                      <option key={d} value={i}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  ساعت محلی
                  <input
                    className="input"
                    type="time"
                    value={draft.hour}
                    onChange={(e) => patch({ hour: e.target.value })}
                    required
                  />
                </label>
                <label>
                  منطقهٔ زمانی پروژه
                  <input
                    list="sp-zones"
                    className="input"
                    dir="ltr"
                    value={draft.zone}
                    required
                    onChange={(e) => patch({ zone: e.target.value })}
                  />
                </label>
                <datalist id="sp-zones">
                  {["UTC", ...Intl.supportedValuesOf("timeZone")].map((z) => (
                    <option value={z} key={z} />
                  ))}
                </datalist>
                <label>
                  تعداد صفحات
                  <input
                    className="input"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={10}
                    value={draft.count || ""}
                    required
                    onChange={(e) => patch({ count: +e.target.value })}
                  />
                </label>
                <label>
                  دستگاه
                  <select
                    className="select"
                    value={draft.mode}
                    onChange={(e) => {
                      const mode = e.target.value;
                      if (
                        mode === "both" ||
                        mode === "mobile" ||
                        mode === "desktop"
                      )
                        patch({ mode });
                    }}
                  >
                    <option value="mobile">موبایل</option>
                    <option value="desktop">دسکتاپ</option>
                    <option value="both">هر دو</option>
                  </select>
                </label>
              </div>
              <div className="sp-flex">
                <h4>انتخاب صفحات</h4>
                {r.connected && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    disabled={busy}
                    onClick={() => send({ op: "preview" })}
                  >
                    دریافت پیش‌نمایش سرچ کنسول
                  </button>
                )}
              </div>
              <p className="sp-muted">
                {r.note ||
                  (r.connected
                    ? "برای رتبه‌بندی با کلیک‌های واقعی، پیش‌نمایش را دریافت کنید."
                    : "اتصال سرچ کنسول موجود نیست. از صفحات کلیدی و ممیزی استفاده می‌شود.")}
              </p>
              <div className="sp-pin">
                <select
                  className="select"
                  aria-label="انتخاب برای سنجاق کردن"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                >
                  <option value="">انتخاب صفحهٔ مهم</option>
                  {r.pages
                    .filter((p) => !draft.pins.includes(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {address(p.url)}
                      </option>
                    ))}
                </select>
                <button
                  className="btn"
                  type="button"
                  disabled={!pin || draft.pins.length >= draft.count}
                  onClick={() => {
                    patch({ pins: [...draft.pins, pin] });
                    setPin("");
                  }}
                >
                  <Pin size={16} aria-hidden />
                  سنجاق
                </button>
              </div>
              {draft.pins.map((id, i) => (
                <div className="sp-flex" key={id}>
                  <span>
                    سنجاق {fa(i + 1)} ·{" "}
                    <bdi>
                      {address(
                        r.pages.find((p) => p.id === id)?.url ??
                          "صفحهٔ نامعتبر",
                      )}
                    </bdi>
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() =>
                      patch({ pins: draft.pins.filter((k) => k !== id) })
                    }
                  >
                    برداشتن سنجاق
                  </button>
                </div>
              ))}
              <ol className="sp-list">
                {selected.map((p) => (
                  <li key={p.id}>
                    <bdi dir="ltr">{address(p.url)}</bdi>
                    <span>
                      {reasons[p.why]}{" "}
                      {p.clicks !== undefined &&
                        " · " + fa(p.clicks) + " کلیک جست‌وجو"}
                    </span>
                  </li>
                ))}
              </ol>
              <div role="status" className="sp-note">
                {!valid ? (
                  "روز، ساعت، منطقهٔ زمانی معتبر و تعداد ۱ تا ۱۰ صفحه را بررسی کنید. تعداد سنجاق‌ها نباید از ظرفیت بیشتر شود."
                ) : !n ? (
                  "ابتدا یک صفحهٔ عمومی مجاز به پروژه اضافه کنید."
                ) : (
                  <>
                    {fa(selected.length)} صفحه · {fa(n)} تست اولیه و حداکثر{" "}
                    {fa(n)} تست تأییدی
                    <p>
                      {n * 2 < max &&
                        !r.unlimited &&
                        "سقف این فهرست " + fa(2 * n) + " اعتبار است. "}
                      سقف هفتگی در ظرفیت کامل {fa(r.unlimited ? 0 : max)} اعتبار
                      از شارژ اکانت مشترک است. استفاده از کش و تلاش فنی تکراری
                      هزینهٔ اضافه ندارد.
                    </p>
                    {max > r.limit && (
                      <p>سقف روزانه برای همهٔ تأییدها کافی نیست.</p>
                    )}
                    {r.connected && (
                      <p>
                        در هر اجرا، جای خالی پس از صفحات سنجاق‌شده با تازه‌ترین
                        داده‌های جست‌وجو پر می‌شود.
                      </p>
                    )}
                  </>
                )}
              </div>
              <label className="sp-check">
                <input
                  type="checkbox"
                  className="checkbox checkbox-primary"
                  checked={accepted}
                  onChange={(e) => accept(e.target.checked)}
                />
                با ارسال نشانی‌های عمومی به گوگل و هزینهٔ هفتگی نمایش‌داده‌شده
                موافقم.
              </label>
            </>
          )}
          {(draft.enabled || r.schedule.enabled) && (
            <button
              type="submit"
              className="btn btn-primary"
              disabled={
                busy ||
                (draft.enabled
                  ? !accepted || !n || !valid || (!r.enabled && !r.crux)
                  : !r.schedule.enabled)
              }
            >
              {draft.enabled
                ? "ذخیرهٔ پایش هفتگی"
                : "توقف پایش و لغو تست‌های شروع‌نشده"}
            </button>
          )}
        </form>
      )}
    </details>
  );
}
