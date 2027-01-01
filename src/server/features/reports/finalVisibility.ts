import { type Context, resolve } from "../visibility/scope";
import { history, report } from "../visibility/audits";
import { section, missing, num } from "./finalDocument";
const dot = " · ";
export async function visibility(c: Context) {
  const title = "معرفی سایت به هوش مصنوعی";
  const scope = await resolve(c).catch(() => null);
  if (!scope)
    return missing(title, "تأیید دامنه و دسترسی به این بخش را بررسی کنید.");
  const [latest] = await history(scope);
  if (!latest)
    return missing(title, "نمایهٔ برند را تأیید و نتیجهٔ خزش را ارزیابی کنید.");
  const v = await report(scope, latest.id);
  const { identityHistory } = await import("../visibility/identityHistory");
  const checks = await identityHistory(scope, latest.id, v.profile).catch(
    () => null,
  );
  const known = checks?.filter((x) => x.state !== "pending");
  const open =
    known?.filter((x) => x.state === "open" || x.state === "returned").length ??
    0;
  const shared = known?.filter((x) => x.state === "consistent").length ?? 0;
  const fixed = known?.filter((x) => x.state === "fixed").length ?? 0;
  const identity =
    known?.length && checks
      ? dot +
        "پیگیری هویت برند در " +
        num(checks.length) +
        " صفحه · " +
        num(fixed) +
        " اصلاح‌شده · " +
        num(open) +
        " نیازمند بررسی · " +
        num(checks.length - known.length) +
        " نامشخص" +
        (shared ? dot + num(shared) + " صفحه با شناسهٔ یکسان" : "")
      : "";
  const dates =
    known?.map((x) => Date.parse(x.latest.at)).filter(Number.isFinite) ?? [];
  const last = dates.length
    ? new Date(Math.max(...dates)).toLocaleDateString("fa-IR", {
        timeZone: "Asia/Tehran",
      })
    : "";
  const problems = v.runs.filter((x) => x.critical).length;
  return section(
    title,
    num(v.urls.length) +
      " صفحه در نمونه" +
      dot +
      num(v.runs.length) +
      " عامل بررسی‌شده" +
      dot +
      num(problems) +
      " عامل با ایراد جدی" +
      dot +
      num(v.conflicts.length) +
      " تفاوت شناسه در ممیزی" +
      identity +
      (last ? dot + "آخرین پیگیری " + last : ""),
    "دسترسی خزنده‌ها و سازگاری نشانه‌های برند را بررسی کنید. این بررسی میزان حضور در پاسخ هوش مصنوعی را نمی‌سنجد.",
    v.at,
    problems ||
      open ||
      (checks && known?.length
        ? checks.length > known.length
        : v.conflicts.length)
      ? "review"
      : "available",
  );
}
