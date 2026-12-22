import { normalizeTopicText, sameSitePage } from "@/shared/contentClusters";
import {
  focusInstruction,
  offTopicComparison,
  subjectKey,
} from "@/shared/articleFocus";
import type { SkillRun } from "@/shared/automaticSkills";
import { topicMessages } from "@/shared/writingTopic";

// Owner-approved vocabulary is scoped to the exact site and subject.
// Do not extend an editorial convention to unrelated projects or markets.
export function editorialTerms(domain: string | null, subject: string) {
  if (!domain || !sameSitePage("https://chekadbam.com/", domain)) return [];
  const terms = ["روف گاردن", "بام سبز"];
  const text = " " + normalizeTopicText(subject) + " ";
  return terms.some((term) => text.includes(" " + term + " ")) ? terms : [];
}

export function projectWritingNote(domain: string | null, subject: string) {
  if (!domain || !sameSitePage("https://chekadbam.com/", domain)) return "";
  if (
    !editorialTerms(domain, subject).length &&
    !normalizeTopicText(subject).includes("آبیاری")
  )
    return "";
  return "در توضیح روش آبیاری چکادبام، مبنا آبیاری قطره‌ای اتوماتیک است. برای هر نمونه‌کار فقط مشخصات مستند همان پروژه را بیان کن. نوع تجهیزات، دبی و زمان‌بندی را حدس نزن.";
}

export function topicFocus(domain: string | null, keyword: string) {
  const terms = editorialTerms(domain, keyword);
  return {
    instruction: [
      focusInstruction(keyword, terms),
      projectWritingNote(domain, keyword),
    ]
      .filter(Boolean)
      .join(" "),
    rejects: (text: string) => offTopicComparison(keyword, text, terms),
  };
}

export function distinctTopics<T extends { keyword: string }>(
  rows: T[],
  domain: string,
) {
  const seen = new Set<string>();
  return rows.filter(({ keyword }) => {
    const key = subjectKey(keyword, editorialTerms(domain, keyword));
    if (!key || seen.has(key) || topicFocus(domain, keyword).rejects(keyword))
      return false;
    seen.add(key);
    return true;
  });
}

// Old reports can be displayed for a month. Apply the same checks when reading
// them without rerunning paid research or rewriting the stored report.
export function reviewStoredTopic(run: SkillRun): SkillRun {
  const topic = run.writingTopic;
  if (topic?.status !== "ready") return run;
  const focus = topicFocus(run.topicMarket?.domain ?? null, topic.keyword);
  if (!focus.rejects([topic.keyword, topic.title, topic.angle].join(" ")))
    return run;
  return {
    ...run,
    writingTopic: { status: "off_topic" },
    report: topicMessages.off_topic,
  };
}
