import type { FormEvent } from "react";
export const field = "input input-bordered w-full mt-1";
export const panel =
  "rounded-2xl bg-base-100 border border-base-300 shadow-sm p-5 space-y-4 text-sm";
export const devices = { mobile: "موبایل", desktop: "دسکتاپ" };
export const num = (n: number) => n.toLocaleString("fa");
export function Place({
  initial,
}: {
  initial: { country: string; city: string; device: string };
}) {
  return (
    <>
      <label>
        کشور <span className="opacity-60"> (کد دوحرفی)</span>
        <input
          name="country"
          className={field}
          required
          maxLength={2}
          pattern="[a-zA-Z]{2}"
          defaultValue={initial.country}
          dir="ltr"
        />
      </label>
      <label>
        شهر
        <input
          name="city"
          className={field}
          required
          maxLength={80}
          defaultValue={initial.city}
        />
      </label>
      <label>
        دستگاه
        <select
          className="select select-bordered w-full mt-1"
          name="device"
          defaultValue={initial.device}
        >
          <option value="mobile">موبایل</option>
          <option value="desktop">دسکتاپ</option>
        </select>
      </label>
    </>
  );
}
export function values(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const text = (key: string) => String(form.get(key) ?? "");
  return {
    text,
    place: {
      city: text("city"),
      country: text("country").toUpperCase(),
      device: text("device"),
    },
  };
}
