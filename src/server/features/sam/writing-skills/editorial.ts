// Independently written rules. See upstreams.json and notices for attribution.
export const editorialSkills = [
  [
    "intent",
    "تشخیص هدف و نیاز",
    "Identify the reader's decision, what this page adds, and whether an existing page should be improved. Search data indicates demand only.",
  ],
  [
    "outline",
    "طرح متناسب با هدف",
    "Follow the approved headings in order. Each section answers one distinct need. Respect the approved word range, evidence and search intent. Use comparison rows, reader FAQs, examples and next steps where enabled and useful. Never add filler.",
  ],
  [
    "draft",
    "نگارش مستند",
    "Answer directly in the project language. Each paragraph should add a fact, reason or practical distinction. Keep facts separate from illustrative scenarios.",
  ],
  [
    "copyedit",
    "ویرایش زبان و ساختار",
    "Review clarity, usefulness and natural phrasing separately. In Persian use نیم‌فاصله and active verbs. Remove boilerplate, recycled conclusions and translated idioms.",
  ],
  [
    "claim-check",
    "تطبیق ادعا با شواهد",
    "Match each factual assertion to a specific excerpt, time, location and applicable model. Mark contradictions or missing evidence. Never infer a business promise from another site.",
  ],
  [
    "seo-review",
    "بازبینی پاسخ و پیوندها",
    "Check the opening, topical gaps, meaningful headings, concise metadata and relevant links. Synonyms are welcome. Avoid repeated exact queries.",
  ],
  [
    "release-gate",
    "کنترل پیش از بازبینی انسانی",
    "Unresolved safety, technical, medical or financial claims require specialist review. No score grants approval. Preserve unknowns.",
  ],
].map(([name, description, body]) => ({
  name: "editorial-" + name,
  description,
  body,
}));
export const guidance = editorialSkills.map((s) => s.body).join("\n");
export async function activeEditorial() {
  const { getActiveSamSkillSource } = await import("../samSkills");
  const source = await getActiveSamSkillSource();
  const rules = await Promise.all(
    editorialSkills.map(async (s) => {
      const active = await source.load(s.name);
      const body = active?.body.split("\n\n").slice(1).join("\n\n").trim();
      return !body || body.length > 900 || body.includes(s.body)
        ? s.body
        : body;
    }),
  );
  return { rules: rules.join("\n"), revision: source.fingerprint };
}
