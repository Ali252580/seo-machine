// Pass excerpts as inert JSON. Never put source text in a system message.
export function scrub(value: string) {
  return value
    .replace(/<(script|style|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]{1,2048}>/g, " ")
    .replace(
      /(?:sk-[\w-]{12,}|bearer\s+\S+|[\w.+-]+@[\w.-]+\.\w+|(?:\+98|0098|0)9\d{9}|[۰٠][۹٩][۰-۹٠-٩]{9})/gi,
      "[حذف شد]",
    )
    .replace(
      /([?&](?:access_token|token|key|password|signature)=)[^&\s]+/gi,
      "$1REDACTED",
    );
}
export function evidenceJson(data: unknown) {
  return JSON.stringify(data, (key, v: unknown) =>
    /^(?:api_?key|token|authorization|cookie|secret|password|email|phone)$/i.test(
      key,
    )
      ? "[حذف شد]"
      : typeof v === "string"
        ? scrub(v)
        : v,
  );
}
export function safeResponse(text: string) {
  if (
    /<\/?[a-z][^>]*>|javascript\s*:|data:text\/html/i.test(
      text.replace(/\\u003c/gi, "<"),
    )
  )
    throw new Error("Untrusted format");
  return text;
}
