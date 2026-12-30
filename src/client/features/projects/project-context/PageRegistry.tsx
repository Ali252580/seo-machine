import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { shortPageLabel } from "@/shared/pageNames";
const n = (num: number) => num.toLocaleString("fa");
const date = (v: string) => new Date(v).toLocaleDateString("fa-IR");
export function PageRegistry({
  projectId,
  updated,
}: {
  projectId: string;
  updated: string;
}) {
  const [open, toggle] = useState(false);
  const [q, set] = useState("");
  const [filter, choose] = useState("کشف");
  const [max, more] = useState(10);
  const { data, isError, refetch } = useQuery({
    queryKey: ["pageRegistry", projectId, updated],
    queryFn: async () =>
      (await import("@/serverFunctions/pageRegistry")).getRegistry({
        data: { projectId },
      }),
    enabled: open,
    staleTime: 60000,
  });
  const rows = data?.pages ?? [];
  const lists: Record<string, typeof rows> = {
    کشف: rows,
    خزش: rows.filter((r) => r.crawled),
    خوانده‌شده: rows.filter((r) => r.read),
    "سرچ کنسول": rows.filter((r) => r.gsc),
    حافظه: rows.filter((r) => r.memory),
    "صفحهٔ کلیدی": rows.filter((r) => r.verified),
    "نیازمند بررسی": rows.filter(
      (r) => r.reason || r.memory === "قدیمی" || r.memory === "در انتظار",
    ),
  };
  const matches = lists[filter].filter((r) =>
    [
      r.url,
      r.title,
      shortPageLabel(r.url),
      r.memory,
      ...r.sources.map((s) => s.label),
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  return (
    <details
      className="min-w-0 border-y border-base-300 py-2"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary className="cursor-pointer py-2 text-primary font-medium">
        پوشش صفحات و سابقهٔ حافظه
      </summary>
      {open &&
        (isError ? (
          <button className="btn" onClick={() => void refetch()}>
            دریافت دوبارهٔ فهرست
          </button>
        ) : !data ? (
          <p role="status">در حال دریافت شواهد…</p>
        ) : (
          <div className="space-y-3 py-2">
            <div className="flex flex-wrap gap-2">
              {Object.entries(lists).map(([label, list]) => (
                <button
                  type="button"
                  className={
                    "btn btn-sm min-h-10 " +
                    (filter === label ? "btn-primary" : "btn-soft")
                  }
                  key={label}
                  aria-pressed={filter === label}
                  onClick={() => {
                    choose(label);
                    more(10);
                  }}
                >
                  {label}{" "}
                  {label === "سرچ کنسول" && !data.search && !list.length
                    ? "نامشخص"
                    : n(list.length)}
                </button>
              ))}
            </div>
            <details className="text-xs leading-6">
              <summary className="cursor-pointer py-1">
                منبع و تاریخ داده‌ها
              </summary>
              <p>
                {data.search
                  ? "سرچ کنسول وب در همهٔ کشورها از " +
                    date(data.search.startDate) +
                    " تا " +
                    date(data.search.endDate) +
                    "، " +
                    n(data.search.count) +
                    " صفحه در نمونه" +
                    (data.search.limited ? " (محدود به هزار ردیف)" : "") +
                    ". فهرست شامل سوابق قبلی پروژه نیز هست."
                  : "دادهٔ تازهٔ سرچ کنسول در دسترس نیست. فقط شواهد ذخیره‌شده نمایش داده می‌شود."}
              </p>
              <p>
                خزش و خواندن مربوط به آخرین ممیزی کامل‌شده است. مشاهده در سرچ
                کنسول، وضعیت فعلی ایندکس را تضمین نمی‌کند. صفحهٔ کلیدی یعنی در
                فهرست پروژه ثبت شده است. حافظه پس از ۳۰ روز قدیمی محسوب می‌شود.
              </p>
            </details>
            <details>
              <summary className="cursor-pointer py-2">
                {n(data.saved)} عبارت ذخیره‌شده · {n(data.keywords.length)}{" "}
                عبارت در حافظه
              </summary>
              {data.keywords.map((k) => (
                <div key={k.version} className="py-1">
                  {k.title} · {k.memory} · {date(k.at)} · <bdi>{k.version}</bdi>
                </div>
              ))}
            </details>
            <input
              type="search"
              className="input w-full"
              aria-label="جست‌وجو در فهرست صفحات"
              placeholder="عنوان، نشانی یا منبع"
              value={q}
              onChange={(e) => {
                set(e.target.value);
                more(10);
              }}
            />
            {!matches.length && (
              <p role="status">صفحه‌ای با این مشخصات پیدا نشد.</p>
            )}
            <ul className="divide-y divide-base-200">
              {matches.slice(0, max).map((r) => (
                <li key={r.url} className="py-3 space-y-1">
                  <a
                    target="_blank"
                    rel="noopener noreferrer"
                    title={r.url}
                    href={r.url}
                    className="text-primary block truncate"
                  >
                    {r.title || shortPageLabel(r.url)}
                  </a>
                  <p className="text-xs leading-6">
                    {r.sources
                      .map((s) => s.label + (s.at ? " " + date(s.at) : ""))
                      .join(" · ")}
                  </p>
                  {(r.memory || r.reason) && (
                    <p className="text-xs">
                      {r.reason} {r.memory} <bdi>{r.version}</bdi>
                    </p>
                  )}
                  {r.aliases.length > 0 && (
                    <details>
                      <summary>نشانی‌های هم‌ارز</summary>
                      {r.aliases.map((a) => (
                        <bdi key={a} className="block break-all">
                          {a}
                        </bdi>
                      ))}
                    </details>
                  )}
                </li>
              ))}
            </ul>
            {max < matches.length && (
              <button
                type="button"
                className="btn"
                onClick={() => more(max + 10)}
              >
                نمایش بیشتر
              </button>
            )}
          </div>
        ))}
    </details>
  );
}
