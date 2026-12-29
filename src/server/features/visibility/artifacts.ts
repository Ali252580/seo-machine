import type { Report } from "./audits";
import { publicUrl } from "./urls";
import type { Profile } from "@/shared/visibility/profile";
import { guidance } from "@/shared/visibility/messages";
const plain = (s: string) =>
  s
    .replace(/[\p{Cc}#<>[\]()!]/gu, " ")
    .replace(
      /https?:\/\/\S+|\S*(?:token|secret|password|api[_-]?key)\s*[:=]\S*/gi,
      "",
    )
    .trim();
const json = (obj: unknown) =>
  JSON.stringify(obj, null, 2).replaceAll("<", "\\u003c");
export function artifacts(
  profile: Profile,
  at: string,
  r: Report,
  host: string,
) {
  const home = r.urls[0];
  if (!publicUrl(home, host)) return [];
  const safe = (url: string) => !!publicUrl(url, host) && r.urls.includes(url);
  const visible = (url: string) =>
    safe(url) &&
    r.runs.length > 0 &&
    r.runs.every((run) =>
      [1, 2, 3].every((rule) =>
        run.rows.some(
          (row) => row.rule === rule && row.url === url && row.state === "pass",
        ),
      ),
    );
  const refs = [
    ...new Set([home, profile.about, ...profile.pages.map((x) => x.url)]),
  ].filter(visible);
  const social = profile.social.filter((link) => publicUrl(link));
  const fields: Record<string, string[]> = {
    نام: [profile.name, profile.latin, ...profile.aliases],
    توضیح: [profile.description],
    فعالیت: [profile.activity],
    خدمات: profile.services,
    مناطق: profile.regions,
    مراجع: refs,
    پروفایل: social,
  };
  const brand = Object.entries(fields)
    .map(([field, values]) => [
      field,
      values
        .map((v) => (field === "مراجع" || field === "پروفایل" ? v : plain(v)))
        .filter(Boolean)
        .join("، "),
    ])
    .filter((x) => x[1])
    .map(
      ([field, value]) =>
        field + " · " + value + " (تأیید مدیر پروژه، " + at + ")",
    )
    .join("\n");
  const files = [{ name: "brand.txt", body: brand }];
  if (
    !r.conflicts.length &&
    visible(home) &&
    r.runs[0].rows.some(
      (x) => x.rule === 6 && x.url === home && x.state === "pass",
    )
  ) {
    files.push({
      name: "organization.json",
      body: json({
        "@context": "https://schema.org",
        "@type": "Organization",
        "@id": home + "#organization",
        name: profile.name,
        url: home,
        description: profile.description,
        ...(social.length ? { sameAs: social } : {}),
        ...(profile.regions.length ? { areaServed: profile.regions } : {}),
      }),
    });
  }
  for (const [i, page] of profile.pages.entries()) {
    if (
      page.question &&
      page.answer &&
      visible(page.url) &&
      r.confirmed.includes(page.url)
    )
      files.push({
        name: "faq-" + (i + 1) + ".json",
        body: json({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          url: page.url,
          mainEntity: [
            {
              "@type": "Question",
              name: page.question,
              acceptedAnswer: { "@type": "Answer", text: page.answer },
            },
          ],
        }),
      });
  }
  if (refs.length)
    files.push({
      name: "llms.txt",
      body: [
        "# " + plain(profile.name),
        "> " + plain(profile.description),
        "",
        "## صفحات مرجع",
        ...refs.map(
          (url) =>
            "- [" +
            plain(
              profile.pages.find((x) => x.url === url)?.topic ??
                (url === home ? "خانه" : "درباره ما"),
            ) +
            "](" +
            url.replaceAll(")", "%29").replaceAll("(", "%28") +
            ")",
        ),
      ].join("\n"),
    });
  const suggestions = profile.pages.flatMap((page) => {
    if (!safe(page.url) || !page.question) return [];
    const missing = r.runs[0]?.rows.find(
      (row) => row.url === page.url && row.rule === 10 && row.state === "fail",
    );
    return missing
      ? [
          page.url +
            "\n" +
            page.question +
            "\nشاهد · " +
            missing.evidence +
            "\n" +
            guidance[9][2] +
            "\nپیشنهاد · " +
            (page.answer ||
              page.topic + "، [تعریف مستند و کوتاه را تکمیل کنید]") +
            "\nسنجش · اجرای R10 روی خزش جدید",
        ]
      : [];
  });
  if (suggestions.length)
    files.push({ name: "content.txt", body: suggestions.join("\n\n") });
  return files;
}
