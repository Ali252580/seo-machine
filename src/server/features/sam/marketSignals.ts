import { DomUtils, parseDocument } from "htmlparser2";
import { host } from "./marketTargets";
import { pageKey } from "./setupPages";

const localType =
  /^(?:https?:\/\/schema\.org\/)?(?:LocalBusiness|HomeAndConstructionBusiness|Plumber|Electrician|HVACBusiness|RoofingContractor|GeneralContractor|Locksmith|MovingCompany|ProfessionalService|LegalService|Dentist|MedicalBusiness|MedicalClinic|Store|Restaurant|Hotel|RealEstateAgent|AutoRepair|BeautySalon|HairSalon|FoodEstablishment|HealthAndBeautyBusiness|AutomotiveBusiness|FinancialService)$/i;

function localJson(raw: string) {
  try {
    const queue: unknown[] = [JSON.parse(raw)];
    while (queue.length) {
      const item = queue.pop();
      if (!item || typeof item !== "object") continue;
      if ("@type" in item) {
        const types = Array.isArray(item["@type"])
          ? item["@type"]
          : [item["@type"]];
        if (types.some((t) => typeof t === "string" && localType.test(t)))
          return true;
      }
      for (const value of Object.values(item))
        if (value && typeof value === "object") queue.push(value);
    }
  } catch {
    // Invalid JSON-LD is not evidence of a business.
  }
  return false;
}
const ruleLabels = [
  /شرایط (?:و مدارک )?عضویت|مدارک عضویت|membership (?:requirements|criteria|eligibility)/i,
  /شرایط (?:درج|ثبت|انتشار|ارسال)|راهنمای (?:ارسال|نویسندگان)|submission guidelines|write for us|submit (?:an? )?(?:article|listing)/i,
  /تعرفه تبلیغات|تعرفه درج|تبلیغات|advertis(?:e|ing)|media kit/i,
];
export function marketSignals(html: string, base: string) {
  const doc = parseDocument(html);
  for (const node of DomUtils.findAll(
    (el) => ["noscript", "template", "style"].includes(el.name),
    doc.children,
  ))
    DomUtils.removeElement(node);
  const localSchema = !!DomUtils.findOne(
    (el) =>
      (el.name === "script" &&
        /^application\/ld\+json\b/i.test(el.attribs.type ?? "") &&
        localJson(DomUtils.textContent(el))) ||
      (el.attribs.itemtype ?? "").split(/\s+/).some((t) => localType.test(t)),
    doc.children,
  );
  let phone = false;
  let telCount = 0;
  const outbound = new Set<string>();
  let contact: string | undefined;
  let policy: string | undefined;
  let best = ruleLabels.length;
  for (const link of DomUtils.getElementsByTagName("a", doc)) {
    const href = link.attribs.href?.trim();
    if (!href || href.length > 2048) continue;
    if (/^tel:\s*\+?[\s()۰-۹٠-٩0-9.-]*[۰-۹٠-٩0-9]/i.test(href)) {
      phone = true;
      telCount++;
      continue;
    }
    if (!URL.canParse(href, base)) continue;
    const u = new URL(href, base);
    if (
      !/^https?:$/.test(u.protocol) ||
      !u.hostname.includes(".") ||
      u.href === base ||
      !pageKey(u.href, host(u.href))
    )
      continue;
    if (host(u.href) !== host(base) && outbound.size < 500)
      outbound.add(host(u.href));
    if (
      !contact &&
      host(u.href) === host(base) &&
      /^\/(?:fa\/)?(?:contact(?:-us)?|تماس(?:-با-ما)?)\/?$/i.test(
        decodeURI(u.pathname),
      )
    )
      contact = u.href;
    const label = DomUtils.textContent(link)
      .replace(/[\s‌]+/g, " ")
      .trim();
    if (label.length > 90) continue;
    const priority = ruleLabels.findIndex((r) => r.test(label));
    if (priority >= 0 && priority < best) {
      best = priority;
      policy = u.href;
    }
  }
  return {
    phone,
    contact,
    localSchema,
    policy,
    telCount,
    outbound: [...outbound],
  };
}
