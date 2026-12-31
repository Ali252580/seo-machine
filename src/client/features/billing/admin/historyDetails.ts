export function duration(action: string, details: string | null) {
  if (
    !details ||
    (!action.startsWith("access:") && !action.startsWith("recovery:"))
  )
    return null;
  try {
    const parsed: unknown = JSON.parse(details);
    if (
      parsed &&
      typeof parsed === "object" &&
      action.startsWith("recovery:")
    ) {
      if ("domain" in parsed && typeof parsed.domain === "string")
        return parsed.domain;
      if ("count" in parsed && typeof parsed.count === "number")
        return parsed.count.toLocaleString("fa-IR") + " نشست";
    }
    if (
      parsed &&
      typeof parsed === "object" &&
      "until" in parsed &&
      typeof parsed.until === "string" &&
      Number.isFinite(Date.parse(parsed.until))
    )
      return "موقت تا " + new Date(parsed.until).toLocaleString("fa-IR");
  } catch {
    return null;
  }
  return null;
}
export function teamSubject(action: string, details: string | null) {
  if (!action.startsWith("team:") || !details) return "";
  try {
    const parsed: unknown = JSON.parse(details);
    return parsed &&
      typeof parsed === "object" &&
      "subject" in parsed &&
      typeof parsed.subject === "string"
      ? parsed.subject
      : "";
  } catch {
    return "";
  }
}
