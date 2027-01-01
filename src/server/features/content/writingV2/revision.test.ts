import { it, expect, afterEach, vi } from "vitest";
import { z } from "zod";
import { compose, type Receipt } from "./live";
import {
  axes,
  type Article,
  type LiveInput,
  liveCap,
  toEditor,
} from "@/shared/liveWriting";
import { applyRevision, formatArticle } from "./revision";
import { proseIssue, shorterParagraphs } from "@/shared/editorialText";
import { savedSchema } from "@/client/features/content/ReportDetails";
vi.mock("cloudflare:workers", () => ({ env: {} }));
afterEach(() => vi.unstubAllGlobals());
const title = "مقایسه بام سبز گسترده و متمرکز";
const heading = "مقایسهٔ دو بام از نظر نگهداری";
const goodTable =
  heading +
  "\n| معیار | گسترده | متمرکز |\n| نگهداری | کمتر | بیشتر |\n| بستر | کم‌عمق | عمیق‌تر |";
const meta =
  "برای مقایسه بام سبز، شرایط نگهداری، بستر و هدف ساختمان را در نظر بگیرید.";
const opening =
  "اگر رسیدگی کمتر برای ساختمان مهم است، بام سبز گسترده مناسب‌تر است.";
function example() {
  const plan: NonNullable<LiveInput["plan"]> = {
    intent: "compare",
    locale: "fa",
    question: title,
    audience: "مدیر ساختمان",
    value: "راهنمای عملی برای مدیر ساختمان",
    action: "new",
    outline: [
      {
        id: "B2",
        heading,
        level: 2,
        goal: "نگهداری",
        locked: false,
        format: "table",
        claimIds: ["c1"],
      },
    ],
    voice: [],
    links: [],
    approved: true,
    demand: [],
    revision: "1",
  };
  const input: LiveInput = {
    projectId: crypto.randomUUID(),
    requestId: crypto.randomUUID(),
    title,
    keyword: "بام سبز",
    brief: plan.value,
    plan,
    mode: "standard",
    sources: [1, 2, 3].map((i) => ({
      url: "https://ref.test/" + i,
      note: "An extensive green roof usually requires less maintenance.",
      proof: { at: new Date().toISOString(), signature: "a".repeat(64) },
    })),
  };
  const draft: Article = {
    title,
    meta,
    blocks: [
      { id: "B1", text: opening, claimIds: ["c1"], links: [] },
      { id: "B2", text: goodTable, claimIds: ["c1"], links: [] },
    ],
  };
  return { draft, input, plan };
}
function audit(score = 5, accuracy = score) {
  return {
    ratings: Object.fromEntries(
      axes.map((axis) => [
        axis,
        {
          reason: "معیارهای انتخاب روشن است.",
          quote: "B1.1",
          score: String(axis === "صحت" ? accuracy : score),
        },
      ]),
    ),
    findings: [],
    verdict: "pass",
  };
}
function mock(...values: unknown[]) {
  const requests: { role: string; payload: string }[] = [];
  const call = vi.fn(async (_url: string, options: RequestInit) => {
    if (typeof options.body !== "string") throw Error("missing body");
    const request = z
      .object({
        model: z.string(),
        text: z.object({ format: z.object({ name: z.string() }) }),
        input: z.string(),
      })
      .parse(JSON.parse(options.body));
    const value = values.shift();
    requests.push({ role: request.text.format.name, payload: request.input });
    if (value instanceof Error) throw value;
    if (value === undefined) throw Error("unexpected extra billable request");
    return Response.json({
      id: "fake-" + requests.length,
      model: request.model,
      status: "completed",
      usage: { input_tokens: 450, output_tokens: 300 },
      output: [
        {
          type: "message",
          content: [{ type: "output_text", text: JSON.stringify(value) }],
        },
      ],
    });
  });
  vi.stubGlobal("fetch", call);
  return requests;
}
const bad =
  "در شواهد موجود، بام سبز با عبارت «limited plant diversity» توصیف شده است.";
const replacement = { edits: [{ id: "B1", text: opening }] };
it("automatically repairs a Persian comparison, verifies new excerpts and restores the same record", async () => {
  const { draft, input } = example();
  draft.blocks[0].text = bad;
  draft.blocks[1].text =
    "B2\n" +
    goodTable
      .replace("\n| نگهداری", "‌\n|---|---|---|\n| نگهداری")
      .replace("‌\n", "\n");
  draft.meta = "نامشخص";
  const requests = mock(
    draft,
    audit(4),
    { edits: [...replacement.edits, { id: "meta", text: meta }] },
    audit(),
  );
  const receipts: Receipt[] = [];
  const steps: string[] = [];
  const persisted: string[] = [];
  const result = await compose(
    input,
    "fake",
    receipts,
    async (phase) => {
      steps.push(phase);
      return true;
    },
    async (r) => {
      persisted.push(r.id);
    },
  );
  expect(steps).toEqual(["writing", "critic", "edit", "verify"]);
  expect(requests.map((x) => x.role)).toEqual([
    "write",
    "critic",
    "edit",
    "verify",
  ]);
  expect(requests[3].payload).not.toContain(bad);
  expect(requests[3].payload).toContain(opening);
  expect(requests[3].payload).not.toContain("معیارهای انتخاب روشن است");
  expect(persisted).toEqual(receipts.map((r) => r.id));
  expect(receipts.reduce((n, r) => n + r.usd, 0)).toBeLessThan(liveCap);
  expect(result.draft).toEqual(example().draft);
  expect(result.automation).toMatchObject({
    status: "improved",
    before: draft,
  });
  expect(result.automation?.changed).toEqual(["meta", "B1", "B2"]);
  expect(result.findings).toEqual([]);
  expect(result.gate).toBe("human_review");
  const html = toEditor(result.draft, input.plan, input.sources);
  expect(html.match(/<tr>/g)).toHaveLength(3);
  expect(html).not.toContain("B2");
  const saved = savedSchema.parse({
    answer: { result, receipts, credits: 1 },
    html,
    source: "",
  });
  expect(saved.answer.result.automation?.before).toEqual(draft);
});
it("retains the specialist gate when a troubleshooting example is repaired", async () => {
  const { draft, input, plan } = example();
  draft.title = input.title = plan.question = "علت آب دادن رادیاتور چیست؟";
  input.keyword = "آب دادن رادیاتور";
  plan.intent = "troubleshoot";
  plan.outline[0] = {
    ...plan.outline[0],
    format: "paragraph",
    heading: "چه اطلاعاتی را به تعمیرکار بگوییم؟",
    goal: "چکه",
  };
  draft.meta =
    "برای گزارش چکهٔ رادیاتور به تعمیرکار چه نشانه‌هایی را یادداشت کنیم؟";
  draft.blocks[0].text =
    "آب دادن رادیاتور پس از هواگیری همیشه علت یکسانی ندارد.";
  draft.blocks[1].text =
    "B2 " + plan.outline[0].heading + "\nچکه از [شیر/بدنه] دیده می‌شود.";
  const text =
    plan.outline[0].heading +
    "\nمثلاً بگویید «از صبح کنار شیر رادیاتور چکه می‌بینم. می‌توانید آن را بررسی کنید؟»";
  mock(draft, audit(4), { edits: [{ id: "B2", text }] }, audit());
  const result = await compose(input, "fake", []);
  expect(result.draft.blocks[1].text).toBe(text);
  expect(result.gate).toBe("expert_review");
  expect(result.verdict).toBe("block");
});
it.each([
  ["weaker evidence", audit(5, 3)],
  ["invalid verdict", {}],
  ["timeout", new TypeError("timeout")],
])("keeps the earlier text and cannot pass on %s", async (_, second) => {
  const { draft, input } = example();
  draft.blocks[0].text = bad;
  const calls = mock(draft, audit(4), replacement, second);
  const result = await compose(input, "fake", []);
  expect(calls).toHaveLength(4);
  expect(result.automation?.status).toBe("retained");
  expect(result.draft).toEqual(draft);
  expect(result.verdict).toBe("block");
  expect(result.reviewCost).toBe(second instanceof Error);
});
it("does not bill an extra stage for a clean draft or review-only request", async () => {
  const { draft, input } = example();
  const calls = mock(draft, audit(), audit(2));
  expect((await compose(input, "fake", [])).automation).toEqual({
    status: "checked",
    changed: [],
  });
  expect(
    (await compose({ ...input, mode: "quick", existing: draft }, "fake", []))
      .draft,
  ).toEqual(draft);
  expect(calls.map((c) => c.role)).toEqual(["write", "critic", "critic"]);
});
it("does not call the editor after a cancellation or when its reserve cannot fit", async () => {
  const { draft, input } = example();
  draft.blocks[0].text = bad;
  const calls = mock(draft, audit());
  await compose(input, "fake", [], async (phase) => phase !== "edit");
  expect(calls).toHaveLength(2);
  const ledger: Receipt[] = [];
  const more = mock(draft, audit());
  const result = await compose(input, "fake", ledger, async (phase) => {
    if (phase === "edit") ledger[0].usd = liveCap - 0.01;
    return true;
  });
  expect(result.automation?.status).toBe("budget");
  expect(more).toHaveLength(2);
});
it.each(["<img>", "https://bad.example/", "تنها ۱۰۰ تومان", "", "بدون تیتر"])(
  "rejects an unauthorized change %s",
  (text) => {
    const { draft, input } = example();
    expect(
      applyRevision(input, draft, [{ id: "B2", reasons: [] }], {
        edits: [{ id: "B2", text }],
      }),
    ).toBeUndefined();
  },
);
it("preserves locks, source IDs, structure and text outside explicitly allowed targets", () => {
  const { input, plan, draft } = example();
  plan.outline[0].locked = true;
  const any = [{ id: "B2", reasons: [] }];
  const edit = { edits: [{ id: "B2", text: goodTable.replace("کمتر", "کم") }] };
  expect(applyRevision(input, draft, any, edit)).toBeUndefined();
  plan.outline[0].locked = false;
  expect(applyRevision(input, draft, [], edit)).toBeUndefined();
  expect(
    applyRevision(input, draft, any, {
      edits: [{ ...edit.edits[0], claimIds: ["c2"] }],
    }),
  ).toBeUndefined();
  expect(
    applyRevision(input, draft, any, { edits: [...edit.edits, ...edit.edits] }),
  ).toBeUndefined();
  expect(applyRevision(input, draft, any, edit)?.blocks[1].claimIds).toEqual([
    "c1",
  ]);
});
it("fixes typography and duplicate lines without splitting quotes or changing another locale", () => {
  const { draft, input, plan } = example();
  const line = "اگر برنامهٔ رسیدگی داشته باشید، کار آسان می شود.";
  draft.blocks[0].text = line + "\n" + line;
  expect(formatArticle(draft, input).blocks[0].text).toBe(
    line.replace("می شود", "می‌شود"),
  );
  expect(
    shorterParagraphs(("کلمه ".repeat(32) + "تمام. ").repeat(2).trim()),
  ).toHaveLength(2);
  expect(
    shorterParagraphs("«" + ("کلمه ".repeat(32) + "تمام. ").repeat(2) + "»"),
  ).toHaveLength(1);
  plan.locale = "en";
  expect(formatArticle(draft, input).blocks[0].text).toBe(line);
  expect(
    proseIssue("A full sentence about an English project.", false),
  ).toBeUndefined();
});
it("keeps both independent checks after an edit in deep mode", async () => {
  const { input, draft } = example();
  draft.blocks[0].text = bad;
  const calls = mock(draft, audit(4), audit(4), replacement, audit(), audit());
  const result = await compose(
    { ...input, mode: "deep", deepOptIn: true },
    "fake",
    [],
  );
  expect(calls.map((r) => r.role)).toEqual([
    "write",
    "critic",
    "specialist",
    "edit",
    "verify",
    "specialist",
  ]);
  expect(result.automation?.status).toBe("improved");
});

it.each(["verified", "conflicting", "unavailable"] as const)(
  "reviews claims independently and never lets a perfect score override %s evidence",
  async (status) => {
    const { draft, input, plan } = example();
    const { articleOptions } = await import("@/shared/articleOptions");
    plan.settings = articleOptions.parse({ faq: "off", cta: "off" });
    plan.research = {
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      queries: ["roof"],
      questions: [title],
      urls: [],
      state: "partial",
      gaps: [],
    };
    const panel = { findings: [] };
    const verification = {
      checks: [
        {
          quote: "B1.1",
          status,
          reason: "مدرک مربوط به مقایسه",
          evidenceIds: ["c1"],
          suggestedPatch: "بررسی اطلاعات کاشت",
        },
      ],
    };
    const calls = mock(draft, panel, verification, audit(), panel, {
      edits: [],
    });
    const outcome = await compose(input, "fake", []);
    expect(calls.slice(0, 5).map((r) => r.role)).toEqual([
      "write",
      "research",
      "claims",
      "critic",
      "seo",
    ]);
    expect(outcome.ledger[0].status).toBe(status);
    expect(outcome.findings).toContainEqual(
      expect.objectContaining({ block: "B2", rule: "claim-missing" }),
    );
    expect(outcome.gate).toBe(
      status === "verified" ? "needs_revision" : "blocked",
    );
  },
);
it("never offers a locked block for expanding a short article", async () => {
  const { draft, input, plan } = example();
  const { articleOptions } = await import("@/shared/articleOptions");
  plan.kind = "post";
  plan.settings = articleOptions.parse({
    length: "custom",
    min: 1500,
    max: 1500,
    cta: "off",
    faq: "off",
    research: "standard",
  });
  plan.outline[0].locked = true;
  const calls = mock(draft, audit());
  const result = await compose(input, "fake", []);
  expect(result.findings.some((f) => f.rule === "word-count")).toBe(true);
  expect(calls.map((c) => c.role)).toEqual(["write", "critic"]);
  expect(result.draft).toEqual(draft);
});
