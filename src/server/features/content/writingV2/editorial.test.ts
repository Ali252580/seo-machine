import { afterEach, expect, it, vi } from "vitest";
import { allowed, attest, verifyPlan } from "./policy";
import { compose, mergePatch } from "./live";
import {
  axes,
  liveInput,
  toEditor,
  draftHtml,
  type Article,
  type LiveInput,
} from "@/shared/liveWriting";
import {
  cleanHeading,
  inferIntent,
  reviewGate,
  suggestedOutline,
  titles,
  voiceStyle,
  type Plan,
} from "@/shared/editorial";
import { writingChecks } from "@/shared/writingChecks";
vi.mock("cloudflare:workers", () => ({ env: {} }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const a = {
  id: crypto.randomUUID(),
  domain: "one.test",
  languageCode: "fa",
  locationCode: 2364,
};
const b = {
  ...a,
  id: crypto.randomUUID(),
  domain: "two.test",
  languageCode: "en",
  locationCode: 2840,
};
const topic = "علت آب دادن رادیاتور بعد از هواگیری چیست؟";
const defaultPlan: Plan = {
  intent: "troubleshoot",
  action: "new",
  locale: "fa",
  question: topic,
  audience: "صاحب خانه",
  value: "تشخیص چکه پس از بستن شیر",
  outline: suggestedOutline("troubleshoot", "fa", topic),
  voice: [],
  links: [],
  approved: true,
  demand: [],
  revision: "1",
};
const sample = {
  title: topic,
  meta: "چکهٔ آب رادیاتور پس از هواگیری را بررسی کنید.",
  blocks: [
    "چند قطره آب باقی‌مانده با چکهٔ مداوم تفاوت دارد.",
    ...defaultPlan.outline.map(
      (o) => o.heading + "\nپاسخ آزمایشی به " + o.goal,
    ),
  ].map((text, i) => ({
    text,
    id: "B" + (i + 1),
    claimIds: i === 1 ? ["c1"] : [],
    links: [],
  })),
};
async function data(project = a) {
  vi.stubEnv(
    "BETTER_AUTH_SECRET",
    "fake-editorial-test-key-not-live-0123456789",
  );
  const refs = await attest(
    project.id,
    "source",
    Array.from({ length: 3 }, (_, i) => ({
      title: "مرجع " + i,
      url: "https://ref.test/" + i,
      language: "fa",
      excerpt: "این فقط یک مدرک آزمایشی برای بررسی پیوندها است.",
    })),
  );
  return liveInput.parse({
    projectId: project.id,
    requestId: crypto.randomUUID(),
    title: topic,
    keyword: "نشتی رادیاتور",
    brief: defaultPlan.value,
    plan: { ...defaultPlan, locale: project.languageCode },
    sources: refs.map((r) => r.editorial),
  });
}
it("binds project, domain, language, proof and unmodified passage", async () => {
  const config = JSON.stringify({ [a.id]: a.domain, [b.id]: b.domain });
  expect(allowed(a)).toBe(true);
  expect(allowed(b, config)).toBe(true);
  expect(allowed({ ...a, domain: b.domain }, config)).toBe(false);
  expect(allowed(a, "not-json")).toBe(false);
  const input = await data();
  expect(await verifyPlan(a, input)).toBe(true);
  expect(
    await verifyPlan(b, {
      ...input,
      projectId: b.id,
      plan: { ...defaultPlan, locale: "en" },
    }),
  ).toBe(false);
  input.sources[0].note += " changed";
  expect(await verifyPlan(a, input)).toBe(false);
});
it("varies the template and permits natural synonyms, optional brand and unused evidence", async () => {
  expect(inferIntent(topic)).toBe("troubleshoot");
  const input = await data();
  expect(defaultPlan.outline[0].heading).toContain("چکه");
  expect(
    suggestedOutline("service", "fa", "تعمیر").some(
      (o) => o.format === "table",
    ),
  ).toBe(false);
  expect(suggestedOutline("compare", "en", "Heat sources")[0].format).toBe(
    "table",
  );
  expect(titles(topic, topic, "troubleshoot", "fa")).toHaveLength(3);
  const rules = writingChecks(sample, input).map((f) => f.rule);
  expect(rules).toContain("expert");
  expect(
    rules.filter((x) => ["brand", "table", "citation", "topic"].includes(x)),
  ).toEqual([]);
  expect(toEditor(sample, input.plan, input.sources)).toContain(
    'href="https://ref.test/0"',
  );
  expect(toEditor(sample, input.plan, input.sources)).not.toContain(
    "ref.test/1",
  );
  const fake: Article = structuredClone(sample);
  fake.blocks[0].links = ["javascript:bad"];
  fake.blocks[0].claimIds = ["c8"];
  expect(
    writingChecks(fake, input).some(
      (f) => f.rule === "citation" && f.severity === "block",
    ),
  ).toBe(true);
  expect(toEditor(fake, input.plan, input.sources)).not.toContain(
    "javascript:",
  );
});
it.each([
  "در دنیای امروز، ",
  "همه چیز درباره ",
  "از سیر تا پیاز ",
  "بررسی جامع ",
  "راهنمای جامع و کامل ",
  "راهنمای کامل ",
  "نگاهی به ",
  "آشنایی با ",
  "بررسی تخصصی ",
  "معرفی جامع ",
])("edits a concrete heading instead of %s", (phrase) => {
  expect(cleanHeading(phrase + "دلایل چکه کردن شیر")).toBe(
    "دلایل چکه کردن شیر",
  );
});
it("keeps all other lines and citation IDs immutable", async () => {
  const v: LiveInput = {
    ...(await data()),
    mode: "patch",
    existing: sample,
    target: { block: "B2", line: 1 },
  };
  const patch = {
    ...sample,
    blocks: [{ ...sample.blocks[1], text: "متن تازه" }],
  };
  const result = mergePatch(v, patch);
  expect(result.blocks[1].text).toBe(
    defaultPlan.outline[0].heading + "\nمتن تازه",
  );
  expect(result.blocks.slice(2)).toEqual(sample.blocks.slice(2));
  expect(() => mergePatch(v, sample)).toThrow();
  expect(() =>
    mergePatch(v, { ...patch, blocks: [{ ...patch.blocks[0], claimIds: [] }] }),
  ).toThrow();
  v.plan!.outline[0].locked = true;
  expect(() => mergePatch(v, patch)).toThrow();
});
it("retains a draft gate through false positives, edits and limited sources", () => {
  expect(reviewGate("pass", false, false, false)).toBe("human_review");
  expect(reviewGate("revise", false, false, false)).toBe("needs_revision");
  expect(reviewGate("pass", true, false, false)).toBe("needs_revision");
  expect(reviewGate("pass", false, true, false)).toBe("needs_revision");
  expect(reviewGate("block", true, true, true)).toBe("blocked");
  expect(voiceStyle(["one", "two"])).toBeUndefined();
  expect(
    voiceStyle(["your needs?", "second example", "third example"]),
  ).toMatchObject({ direct: true, usesQuestions: true });
});
it("composes an isolated English brief through a mock official endpoint", async () => {
  const v = await data(b);
  const title = "What is a roof garden?";
  const plan: Plan = {
    ...defaultPlan,
    intent: "explain",
    question: title,
    locale: "en",
    audience: "gardeners",
    value: "Choose a roof layout",
    outline: [],
    voice: [
      "Your plants need adequate water and sunshine.",
      "Your roof should be reviewed before gardening.",
      "Consult your landscape architect for details.",
    ],
  };
  const article: Article = {
    title,
    meta: "Understand the purpose and practical limits of a roof garden.",
    blocks: [
      {
        id: "B1",
        text: "A roof garden is a planted area on a rooftop.",
        claimIds: ["c1"],
        links: [],
      },
    ],
  };
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, opts: RequestInit) => {
      expect(url).toBe("https://api.openai.com/v1/responses");
      if (typeof opts.body !== "string") throw Error("missing body");
      calls.push(opts.body);
      const value =
        calls.length === 1
          ? article
          : {
              ratings: Object.fromEntries(
                axes.map((axis) => [
                  axis,
                  { quote: "B1.1", score: "5", reason: "supported" },
                ]),
              ),
              verdict: "pass",
              findings: [],
            };
      return Response.json({
        model: calls.length === 1 ? "gpt-5.4" : "gpt-5.4-mini",
        id: "fake",
        status: "completed",
        usage: { input_tokens: 100, output_tokens: 100 },
        output: [
          {
            type: "message",
            content: [{ type: "output_text", text: JSON.stringify(value) }],
          },
        ],
      });
    }),
  );
  const outcome = await compose(
    { ...v, title, brief: plan.value, keyword: "roof gardens", plan },
    "test",
    [],
  );
  expect(calls).toHaveLength(2);
  expect(calls[0]).not.toMatch(/آرامکس|صاحب‌خانه|aramax|adequate water/);
  expect(outcome.uncertain).toBe(false);
  expect(outcome.gate).toBe("human_review");
});

it("escapes export metadata and emits one title in the selected language", () => {
  const html = draftHtml(
    { ...sample, title: "<script>not code</script>", meta: '" content="other' },
    { ...defaultPlan, locale: "en" },
  );
  expect(html.match(/<h1>/g)).toHaveLength(1);
  expect(html).not.toContain("<script>");
  expect(html).toContain('dir="ltr"');
  expect(html).toContain("&quot; content=&quot;other");
});
it("unknown claims and misbound internal links stop approval", async () => {
  const input = await data();
  const [link] = await attest(a.id, "link", [
    { title: "Existing", url: "https://one.test/help" },
  ]);
  input.plan!.links = [
    { title: link.title, url: link.url, proof: link.editorial!.proof },
  ];
  expect(await verifyPlan(a, input)).toBe(true);
  input.plan!.links[0].url = "https://two.test/help";
  expect(await verifyPlan(a, input)).toBe(false);
  const draft = structuredClone(sample);
  draft.blocks[1].text += "\n۱۲۳ تومان";
  expect(
    writingChecks(draft, input).some(
      (f) => f.rule === "technical" && f.severity === "block",
    ),
  ).toBe(true);
});

it("enables existing and future projects by default and respects explicit restrictions", () => {
  const sites = [
    {
      ...a,
      id: "890d5e25-dc9f-44ef-a41c-f05a2f33855f",
      domain: "chekadbam.com",
    },
    { ...a, id: "d45ce6fa-4ebb-473b-b54d-da7eafbd6fd3", domain: "aramax24.ir" },
  ];
  for (const project of sites) {
    expect(allowed(project)).toBe(true);
    expect(
      allowed({ ...project, id: crypto.randomUUID(), domain: "example.org" }),
    ).toBe(true);
    expect(allowed({ ...project, domain: null })).toBe(false);
    expect(allowed({ ...project, id: "invalid" })).toBe(false);
    expect(allowed(project, "{}")).toBe(false);
  }
});
it("matches translated terms only on pages actually read for the chosen subject", async () => {
  const { articleMatchers } = await import("../articleSourceMatch");
  const m = articleMatchers("", {
    keyword: "بام سبز",
    selected: [],
    results: [],
    deep: true,
    translatedTopic: "green roof",
  });
  expect(
    m.relevance("Green roofs can include different growing media."),
  ).toBeGreaterThan(0);
  expect(m.relevance("green wall")).toBe(0);
});

import { cleanWriterHeadings } from "./cleanWriterHeadings";
it.each([" ", "\n", " · "])(
  "strips repeated block ID only before the exact heading %j",
  (sep) => {
    const input = { plan: defaultPlan };
    const heading = input.plan.outline[0].heading;
    const draft = {
      title: "عنوان",
      meta: "توضیح",
      blocks: [
        {
          id: input.plan.outline[0].id,
          claimIds: [],
          links: [],
          text: input.plan.outline[0].id + sep + heading + "\nپاسخ",
        },
      ],
    };
    expect(cleanWriterHeadings(draft, input.plan).blocks[0].text).toBe(
      heading + "\nپاسخ",
    );
    draft.blocks[0].text = "B2 تیتر دیگری\nپاسخ";
    expect(cleanWriterHeadings(draft, input.plan)).toEqual(draft);
  },
);

it("blocks copied evidence and untranslated phrases in Persian without flagging an acronym", async () => {
  const ctx = await data();
  const d = structuredClone(sample);
  d.blocks[0].text = "در منبع آمده است «limited plant diversity»";
  const issues = writingChecks(d, ctx);
  expect(
    issues.some((f) => f.rule === "language" && f.severity === "block"),
  ).toBe(true);
  d.blocks[0].text = "نشانگر LCD را در گزارش توصیف کنید.";
  expect(writingChecks(d, ctx).some((f) => f.rule === "language")).toBe(false);
  d.blocks[0].text = ctx.sources[0].note =
    "برای بررسی دقیق به دمای محیط و محل قرارگیری وسایل در خانه توجه کنید.";
  expect(
    writingChecks(d, ctx).some(
      (f) => f.rule === "copy" && f.severity === "block",
    ),
  ).toBe(true);
});
it("shows each cited page once in the editor, preserving the original per-block evidence", async () => {
  const input = await data();
  const d = structuredClone(sample);
  d.blocks[0].claimIds = ["c1"];
  const html = toEditor(d, input.plan, input.sources);
  expect(html.split('href="https://ref.test/0"')).toHaveLength(2);
  expect(html).toContain("منابع");
  expect(d.blocks[1].claimIds).toEqual(["c1"]);
});
