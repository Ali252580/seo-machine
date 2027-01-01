import { matchesFilter } from "@/client/lib/text-filter";

type Project = { name: string; domain?: string | null };
export function projectLabel(project: Project) {
  return project.name === "Default" ? "پیش‌فرض" : project.name;
}
export function projectQuery(value: string) {
  const query = value.trim();
  if (!/^(?:https?:\/\/|www\.)/i.test(query)) return query;
  try {
    const url = new URL(/^www\./i.test(query) ? "https://" + query : query);
    return url.hostname.replace(/^www\./i, "");
  } catch {
    return query;
  }
}
export function matchesProject(project: Project, query: string) {
  return (
    matchesPersianBrand(project, query) ||
    matchesFilter(
      query,
      projectLabel(project),
      project.name,
      project.domain ?? "",
    )
  );
}
// Only use this fallback for a complete Persian word against a Latin label.
// Keep explicit alef and digits; short vowels are often unwritten in Persian.
const sounds: Record<string, string> = {
  ا: "a",
  آ: "a",
  أ: "a",
  ب: "b",
  پ: "p",
  ت: "t",
  ط: "t",
  ث: "s",
  س: "s",
  ص: "s",
  ج: "j",
  چ: "ch",
  ح: "h",
  ه: "h",
  خ: "kh",
  د: "d",
  ذ: "z",
  ز: "z",
  ض: "z",
  ظ: "z",
  ر: "r",
  ژ: "zh",
  ش: "sh",
  غ: "gh",
  ق: "gh",
  ف: "f",
  ک: "k",
  ك: "k",
  گ: "g",
  ل: "l",
  م: "m",
  ن: "n",
  و: "v",
  ی: "y",
  ي: "y",
};

function matchesPersianBrand(project: Project, query: string) {
  const word = query
    .normalize("NFKC")
    .replace(/[\s\u064b-\u065f-]|\u200c|\u200d/g, "")
    .replace(/[۰-۹٠-٩]/g, (c) => String(c.charCodeAt(0) & 15));
  if (!/^[\u0621-\u06ff]{3,}\d*$/.test(word)) return false;
  let key = "";
  for (const ch of word) {
    const sound = sounds[ch] ?? (/\d/.test(ch) ? ch : null);
    if (!sound) return false;
    key += sound;
  }
  if (key.length < 4) return false;
  const labels = [
    project.name,
    ...(project.domain?.split(".").slice(0, -1) ?? []),
  ];
  return labels.some((label) => {
    const latin = label.toLowerCase().replace(/[\s-]/g, "");
    if (!/^[a-z]+\d*$/.test(latin)) return false;
    const candidate = /\d$/.test(key) ? latin : latin.replace(/\d+$/, "");
    let offset = 0;
    for (const letter of candidate.replace(/x/g, "ks")) {
      if (letter === key[offset]) offset++;
      else if (!"aeiou".includes(letter)) return false;
    }
    return offset === key.length;
  });
}
