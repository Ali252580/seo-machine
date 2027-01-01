import { publicUrl } from "./urls";
import { Parser } from "htmlparser2";
import { clean, names, type Profile } from "@/shared/visibility/profile";
import { readSchemaTag, schemaEntities } from "./schemaHints";
import type { PageHints } from "@/shared/visibility/pageSchema";
import type { Proof } from "@/shared/visibility/proof";
function collectId(ids: Set<string>, id: string) {
  if (id && ids.size < 8) ids.add(id);
}
function publicIdentity(value: unknown, url: string) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const u = new URL(value, url);
    const fragment = u.hash;
    u.hash = "";
    if (!publicUrl(u.href) || u.href.length + fragment.length > 300) return "";
    if (fragment && !/^#[a-z0-9_.:-]{1,80}$/i.test(fragment)) return "";
    return u.href + fragment;
  } catch {
    return "";
  }
}
const hidden = new Set([
  "head",
  "script",
  "style",
  "template",
  "noscript",
  "svg",
]);
function identityIssue(
  name: string,
  approved: string[],
  text: string,
  site: unknown,
  origin: string,
) {
  if (
    site !== undefined &&
    (typeof site !== "string" || new URL(site, origin).origin !== origin)
  )
    return "origin";
  if (!name || !approved.includes(name)) return "name";
  if (!text.includes(name)) return "visibility";
}
export function observe(
  html: string,
  url: string,
  p: Profile,
  version: string,
): Proof {
  const schema: PageHints = {};
  const page = p.pages.find((i) => i.url === url);
  const parts: string[] = [],
    json: string[] = [],
    stack: boolean[] = [];
  let heading = "",
    tag = "",
    answer = "",
    matched = false,
    answerTag = "",
    ld = false,
    buffer = "",
    snippetBlocked = false,
    h1 = false,
    found = false,
    confirmed = false;
  const parser = new Parser({
    onopentag(name, attrs) {
      stack.push(
        Boolean(stack.at(-1)) ||
          hidden.has(name) ||
          attrs.hidden !== undefined ||
          attrs["aria-hidden"] === "true" ||
          /display\s*:\s*none|visibility\s*:\s*hidden/i.test(attrs.style ?? ""),
      );
      if (readSchemaTag(name, attrs, url, schema)) {
        ld = true;
        buffer = "";
      }
      if (
        name === "meta" &&
        /^(robots|googlebot)$/i.test(attrs.name ?? "") &&
        /nosnippet|max-snippet:\s*0\b/i.test(attrs.content ?? "")
      )
        snippetBlocked = true;
      if (stack.at(-1)) return;
      if (/^h[1-6]$/.test(name)) {
        matched = false;
        heading = "";
        tag = name;
      }
      if (matched && ["p", "li"].includes(name)) {
        answerTag = name;
        answer = "";
      }
    },
    ontext(t) {
      if (ld) {
        buffer += t;
        return;
      }
      if (stack.at(-1)) return;
      parts.push(t);
      if (tag) heading += t;
      if (answerTag) answer += t;
    },
    onclosetag(name) {
      if (name === "script" && ld) {
        json.push(buffer);
        ld = false;
      }
      if (!stack.pop()) {
        if (tag === name) {
          if (tag === "h1" && heading.trim()) h1 = true;
          matched = !!page?.question && clean(heading) === clean(page.question);
          tag = "";
        }
        if (answerTag === name) {
          if (matched && answer.trim()) {
            found = true;
            if (page?.answer && clean(answer) === clean(page.answer))
              confirmed = true;
          }
          answerTag = "";
        }
      }
    },
  });
  parser.end(html);
  const text = clean(parts.join(" "));
  const approved = names(p).map(clean);
  const brand = approved.some((n) => text.includes(n));
  const contact =
    /(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+98|0)\s*\d(?:[ -]?\d){8,10})/i.test(
      text,
    );
  const ids = new Set<string>();
  let identity: Proof["identity"] = "missing",
    idConflict = false;
  for (const raw of json) {
    try {
      const parsed: unknown = JSON.parse(raw);
      for (const item of schemaEntities(parsed, url, schema)) {
        const name = typeof item.name === "string" ? clean(item.name) : "";
        const expected = new URL(url).origin;
        if (item["@id"] !== undefined) {
          const identifier = publicIdentity(item["@id"], url);
          idConflict ||= identifier !== expected + "/#organization";
          collectId(ids, identifier);
        }
        const mismatch = identityIssue(
          name,
          approved,
          text,
          item.url,
          expected,
        );
        if (mismatch) {
          schema.issue = mismatch;
          identity = "conflict";
        } else if (identity === "missing") identity = "valid";
      }
    } catch {
      identity = "invalid";
    }
  }
  if (ids.size > 1) schema.issue = "multiple";
  return {
    version,
    schema,
    brand,
    contact,
    h1,
    identity,
    idConflict,
    ids: [...ids],
    answer: found,
    confirmedAnswer: confirmed,
    snippetBlocked,
  };
}
