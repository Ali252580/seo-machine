import { reportPageLink } from "./reportPageLink";
import type { Trends } from "./snapshotTrends";
const fa = (n: number) =>
  n.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const metrics = ["clicks", "impressions", "position"] as const;
const labels = ["کلیک", "نمایش", "میانگین جایگاه"];
type Point = Trends["daily"][number]["current"];
type Metric = (typeof metrics)[number];
function value(p: Point, key: Metric) {
  if (!p.row || (key === "position" && !p.row.impressions)) return null;
  return p.row[key];
}
function chart(days: Trends["daily"], key: Metric, index: number) {
  const points = days
    .flatMap((d) => [value(d.current, key), value(d.previous, key)])
    .filter((n) => n !== null);
  const rank = key === "position";
  const min = rank
    ? Math.max(1, Math.floor(Math.min(...points, points[0] ?? 1)))
    : 0;
  const max = Math.max(
    min + 1,
    Math.ceil(Math.max(0, ...points) * (rank ? 1 : 1.05)),
  );
  const x = (i: number) => 40 + (i * 255) / (days.length - 1);
  const y = (n: number) =>
    +(
      rank
        ? 16 + (112 * (n - min)) / (max - min)
        : 128 - (112 * (n - min)) / (max - min)
    ).toFixed(2);
  const ticks = [min, (min + max) / 2, max]
    .map(
      (n) =>
        `<path d="M40 ${y(n)}H295" stroke="#dce5f3"/><text x="34" y="${y(n) + 4}" text-anchor="end">${fa(n)}</text>`,
    )
    .join("");
  function line(which: "current" | "previous") {
    let path = "",
      dots = "",
      connected = false;
    days.forEach((d, i) => {
      const p = d[which],
        n = value(p, key);
      if (n === null) {
        connected = false;
        return;
      }
      const cx = x(i),
        cy = y(n);
      path += (connected ? "L" : "M") + cx + " " + cy;
      connected = true;
      dots += `<circle cx="${cx}" cy="${cy}" r="${days.length > 7 ? 2.3 : 3.6}"><title>${which === "current" ? "دورهٔ جاری" : "دورهٔ قبل"} · ${esc(p.label)} · ${fa(n)}</title></circle>`;
    });
    return `<g class="${which}"><path class="trace" pathLength="1" d="${path}" fill="none" stroke="currentColor"/>${dots}</g>`;
  }
  const dates = [0, Math.floor(days.length / 2), days.length - 1]
    .map(
      (i) =>
        `<text x="${x(i)}" y="150" text-anchor="middle">${esc(days[i].current.label)}</text>`,
    )
    .join("");
  return `<figure><figcaption>${labels[index]}${rank ? " · عدد کمتر بهتر است" : ""}</figcaption><svg dir="ltr" role="img" aria-label="روند روزانهٔ ${labels[index]}" viewBox="0 0 316 160">${ticks}${dates}${line("previous")}${line("current")}</svg></figure>`;
}
function dayTable(days: Trends["daily"]) {
  return `<details><summary>جزئیات روزانهٔ هر دو دوره</summary><table><thead><tr><th>روز</th>${labels.map((l) => "<th>" + l + "</th>").join("")}</tr></thead><tbody>${days
    .map((d) =>
      [d.current, d.previous]
        .map(
          (p) =>
            `<tr><th>${esc(p.label)}</th>${metrics
              .map((k) => {
                const n = value(p, k);
                return "<td>" + (n === null ? "—" : fa(n)) + "</td>";
              })
              .join("")}</tr>`,
        )
        .join(""),
    )
    .join("")}</tbody></table></details>`;
}
function movers(data: Trends["queries"], pages: boolean) {
  const title = pages ? "صفحات" : "عبارت‌های جست‌وجو";
  if (!data)
    return `<section><h2>${title}</h2><p>برای مقایسهٔ دو دوره دادهٔ کافی دریافت نشد.</p></section>`;
  const block = (up: boolean) => {
    const list = (up ? data.gains : data.losses).slice(0, 5);
    const top = Math.abs(list[0]?.clickChange ?? 1);
    const body = list
      .map((r, i) => {
        const a = r.current,
          b = r.previous;
        if (!a || !b || !r.clickChange) return "";
        const diff = Math.abs(r.clickChange);
        const pos =
          a.impressions && b.impressions
            ? Math.round((b.position - a.position) * 10) / 10
            : null;
        const rank =
          pos === null
            ? "—"
            : !pos
              ? "بدون تغییر"
              : fa(Math.abs(pos)) + (pos > 0 ? " بهتر" : " بدتر");
        return `<div class="move"><div class="entry"><span class="order">${fa(i + 1)}</span><bdi>${pages ? reportPageLink(r.key) : esc(r.key)}</bdi><span class="gain" dir="ltr">${up ? "+" : "−"}${fa(diff)}</span></div>
 <div class="track"><i style="width:${(100 * diff) / top}%"></i></div>
 <div class="sub"><span>کلیک از ${fa(b.clicks)} به ${fa(a.clicks)}</span><span>جایگاه · ${rank}</span></div></div>`;
      })
      .join("");
    return `<div class="group ${up ? "positive" : "negative"}"><h3>${up ? "↗ بیشترین رشد کلیک" : "↘ بیشترین افت کلیک"}</h3>${body || "<p>در ردیف‌های قابل مقایسه موردی پیدا نشد.</p>"}</div>`;
  };
  const { common, union, currentOnly, previousOnly } = data.sample;
  const coverage =
    "مشترک در هر دو نمونه · " +
    fa(common) +
    " از " +
    fa(union) +
    (union ? " (" + fa((100 * common) / union) + "٪)" : "") +
    " · فقط دورهٔ جاری " +
    fa(currentOnly) +
    " · فقط دورهٔ قبل " +
    fa(previousOnly);
  const singles = data.onePeriod
    .slice(0, 12)
    .map((r) => {
      const p = r.current ?? r.previous;
      if (!p) return "";
      return (
        "<li><bdi>" +
        (pages ? reportPageLink(r.key) : esc(r.key)) +
        "</bdi> · فقط " +
        (r.current ? "دورهٔ جاری" : "دورهٔ قبل") +
        " · " +
        fa(p.clicks) +
        " کلیک · " +
        fa(p.impressions) +
        " نمایش · جایگاه " +
        (p.impressions ? fa(p.position) : "—") +
        "</li>"
      );
    })
    .join("");
  return `<section class="movers"><h2>${title}</h2><div class="columns">${block(true)}${block(false)}</div><p>${coverage}</p>${singles ? "<details><summary>نمونه‌های یک دوره · نبود ردیف در دورهٔ دیگر به معنی صفر نیست</summary><ul>" + singles + "</ul></details>" : ""}</section>`;
}
export function trendView(data: Trends | null) {
  if (!data)
    return "<section>دادهٔ تکمیلی این بازه از سرچ کنسول دریافت نشد. ارقام ذخیره‌شدهٔ گزارش در بالا آمده‌اند.</section>";
  return `<section class="trends"><h2>روند روزانه</h2><div class="key"><span>بازهٔ انتخابی</span><span>دورهٔ قبل</span></div>
 ${data.daily.length ? `<div class="plots">${metrics.map((k, i) => chart(data.daily, k, i)).join("")}</div>${dayTable(data.daily)}` : "دادهٔ روزانه دریافت نشد."}</section>
 <div class="method">مبنای رتبه‌بندی، تغییر تعداد کلیک است. فقط ردیف‌های مشترک در نمونهٔ دو دوره مقایسه شده‌اند. برای هر دوره تا ۱۰۰۰ عبارت و ۱۰۰۰ صفحه از سرچ کنسول خوانده می‌شود.</div>
 ${movers(data.queries, false)}${movers(data.pages, true)}`;
}
