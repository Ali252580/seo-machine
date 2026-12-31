import { useState } from "react";
import { Search } from "lucide-react";
import type { Device } from "@/shared/speed/model";
import { address, fa, type Report } from "./format";
function compact(url: string) {
  const text = address(url);
  return text.length > 52 ? text.slice(0, 19) + "…" + text.slice(-29) : text;
}
export function Picker({
  r,
  pick,
}: {
  r: Report;
  pick: (id: string, d: Device) => void;
}) {
  const [filter, set] = useState("");
  const pages = r.pages.filter(
    (p) =>
      address(p.url).toLowerCase().includes(filter.toLowerCase().trim()) ||
      p.url.includes(filter.trim()),
  );
  return (
    <div className="sp-choose">
      <label className="sp-search">
        <Search size={16} aria-hidden />
        <input
          type="search"
          value={filter}
          onChange={(e) => set(e.target.value)}
          placeholder="جست‌وجوی صفحه"
          aria-label="جست‌وجوی صفحه"
          dir="auto"
        />
      </label>
      <select
        className="select"
        dir="ltr"
        value={r.page?.id ?? ""}
        onChange={(e) => {
          if (e.target.value) {
            pick(e.target.value, r.device);
            set("");
          }
        }}
        aria-label="صفحهٔ پروژه"
      >
        <option value="" disabled>
          {pages.length ? "انتخاب صفحه" : "موردی پیدا نشد"}
        </option>
        {r.page && !pages.some((p) => p.id === r.page?.id) && (
          <option value={r.page.id}>صفحهٔ فعلی · {compact(r.page.url)}</option>
        )}
        {pages.map((p) => (
          <option value={p.id} key={p.id}>
            {compact(p.url)}
          </option>
        ))}
      </select>
      {filter && <small role="status">{fa(pages.length)} نتیجه</small>}
    </div>
  );
}
