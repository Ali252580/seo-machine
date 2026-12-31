import type { SlowSummary } from "@/shared/speed/summary";
import {
  orderedIssues,
  noEvidence,
  priorityLabels,
  savings,
} from "@/shared/speed/diagnosis";
import { escapeText as esc } from "./summaryHtml";

type Plan = NonNullable<SlowSummary["plans"]>[number];
type Group = ReturnType<typeof orderedIssues>[number];
const fa = (n: number) => n.toLocaleString("fa-IR");
const bytes = (text: string) => new TextEncoder().encode(text).length;

function problem(g: Group, i: number) {
  const evidence = g.items
    .map((f) => {
      const amount = savings(f);
      return (
        '<div><bdi dir="ltr">' +
        esc(f.resource) +
        "</bdi>" +
        (amount ? "کاهش احتمالی " + esc(amount) : "") +
        (f.rule === "cache" ? esc(f.proof) : "") +
        "</div>"
      );
    })
    .join("");
  return (
    '<div class="repair-item"><div class="repair-title"><strong>' +
    fa(i + 1) +
    " · " +
    esc(g.place) +
    "</strong><span>اولویت " +
    priorityLabels[g.rank] +
    "</span></div><p>" +
    esc(g.title) +
    '</p><p class="repair-action">' +
    esc(g.action) +
    "</p><details><summary>روش رفع و محل دقیق</summary><p>" +
    esc(g.cause) +
    "</p><small>" +
    esc(g.reason) +
    '</small><div class="repair-files">' +
    evidence +
    "</div><p><b>روش رفع</b> · " +
    esc(g.fix + " " + g.note) +
    "</p><p><b>بررسی نتیجه</b> · " +
    esc(g.check) +
    "</p></details></div>"
  );
}
function card(plan: Plan, budget: number) {
  const { lab, url } = plan;
  const list = orderedIssues(lab);
  const device = lab.device === "mobile" ? "موبایل" : "دسکتاپ";
  const at = new Date(lab.at).toLocaleDateString("fa-IR", {
    timeZone: "Asia/Tehran",
  });
  const head =
    '<section class="repair-page"><h5>' +
    device +
    " · " +
    (lab.engine === "psi" ? "PageSpeed" : "ممیزی") +
    " · " +
    at +
    '</h5><bdi dir="ltr">' +
    esc(url) +
    "</bdi>";
  if (!list.length)
    return head + "<p>" + esc(noEvidence(lab)) + "</p></section>";
  let left = budget - bytes(head) - 450;
  const items = [];
  for (const [i, group] of list.entries()) {
    const item = problem(group, i);
    const size = bytes(item);
    if (size > left) break;
    left -= size;
    items.push(item);
  }
  const extra =
    items.length > 1
      ? '<details class="repair-more"><summary>سایر مشکلات (' +
        fa(items.length - 1) +
        ")</summary>" +
        items.slice(1).join("") +
        "</details>"
      : "";
  const note =
    items.length < list.length
      ? "<p>برای دیدن جزئیات کامل، این صفحه را در بخش سرعت سایت باز کنید.</p>"
      : "";
  const brief =
    "<p>" +
    esc(list[0].place + " · " + list[0].title) +
    "</p><p>" +
    esc(list[0].action) +
    "</p>";
  return head + (items[0] ?? brief) + extra + note + "</section>";
}
export function repairPlans(plans: SlowSummary["plans"], available: number) {
  if (!plans?.length) return "";
  const first =
    '<section class="repair-plans"><h4>رفع مشکلات سرعت به ترتیب اولویت</h4>';
  const budget = Math.floor((available - bytes(first) - 20) / plans.length);
  const html =
    first + plans.map((p) => card(p, budget)).join("") + "</section>";
  if (bytes(html) <= available) return html;
  return available > 300
    ? "<p>برای بررسی علت کندی هر صفحه، بخش سرعت سایت را باز کنید.</p>"
    : "";
}
