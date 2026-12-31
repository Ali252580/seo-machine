import { section, missing, num } from "./finalDocument";
import { validateSnapshot } from "../sam/auditGuard";
import { parseSnapshot } from "../sam/recommendationSnapshot";
import { SECTION_KEY } from "../sam/weeklyClaim";
import { raw } from "../speed/storage";
const clean = (text: string) =>
  text
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
export async function growth(id: string) {
  const title = "فرصت‌های رشد و بهبود صفحه";
  const stored = parseSnapshot(await raw(id, SECTION_KEY));
  if (!stored.updatedAt || stored.status !== "ready")
    return missing(
      title,
      "وضعیت آخرین تحلیل هفتگی پروژه را در پیشنهادها بررسی کنید.",
    );
  const snapshot = await validateSnapshot(id, stored);
  const items = snapshot.items.filter(
    (x) =>
      (!x.validity || x.validity === "valid") &&
      !["rejected", "cancelled", "verified"].includes(x.decision ?? ""),
  );
  const first = items[0];
  if (!first)
    return section(
      title,
      "در آخرین تحلیل فرصت قابل استفاده‌ای ثبت نشد.",
      "پس از پایش بعدی، پیشنهادها را بازبینی کنید.",
      stored.updatedAt,
    );
  return section(
    title,
    [
      num(items.length) + " پیشنهاد در آخرین تحلیل",
      clean(first.title),
      clean(first.evidence),
    ]
      .filter(Boolean)
      .join(" · "),
    clean(first.action) || "پیشنهاد را در صفحهٔ هدف بررسی کنید.",
    stored.updatedAt,
    "review",
  );
}
