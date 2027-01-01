import { z } from "zod";
import { test, expect, vi, afterEach } from "vitest";
import { writingChecks } from "@/shared/writingChecks";
import { axes, liveInput, toEditor } from "@/shared/liveWriting";
import { compose, type Receipt } from "./live";
vi.mock("cloudflare:workers", () => ({ env: {} }));
const data = {
  projectId: "a3762430-12dc-4029-a1c8-014ea6fe244c",
  requestId: crypto.randomUUID(),
  title: "test topic",
  keyword: "test",
  brief: "test editorial direction",
  sources: ["example.com", "example.org"].map((host) => ({
    url: "https://" + host,
    note: "a sufficiently long evidence note",
  })),
} as const;
const draft = {
  title: data.title,
  meta: "description",
  blocks: ["intro", "heading\nbody", "heading\nbody"].map((text, i) => ({
    id: "B" + (i + 1),
    text,
    claimIds: i ? ["c" + i] : [],
    links: [],
  })),
};
const reply = (model: string, value: unknown) =>
  Response.json({
    model,
    id: "resp",
    status: "completed",
    usage: { input_tokens: 100, output_tokens: 140 },
    output: [
      {
        type: "message",
        content: [{ type: "output_text", text: JSON.stringify(value) }],
      },
    ],
  });
afterEach(() => {
  vi.unstubAllGlobals();
});
test("rejects malformed or duplicate evidence and escapes draft", () => {
  expect(liveInput.safeParse({ ...data, sources: [] }).success).toBe(false);
  expect(
    liveInput.safeParse({
      ...data,
      sources: [data.sources[0], data.sources[0]],
    }).success,
  ).toBe(false);
  expect(
    toEditor({ ...draft, blocks: [{ ...draft.blocks[0], text: "<img>" }] }),
  ).toBe("<p>&lt;img&gt;</p>");
});
test.each(["pass", "misquote", "failure"])(
  "official route and independent review %s",
  async (mode) => {
    const call = vi
      .fn()
      .mockResolvedValueOnce(reply("gpt-5.4", draft))
      .mockResolvedValueOnce(
        mode === "failure"
          ? new Response("", { status: 429 })
          : reply(
              "gpt-5.4-mini",
              mode === "pass"
                ? {
                    verdict: "pass",
                    findings: [],
                    ratings: Object.fromEntries(
                      axes.map((axis) => [
                        axis,
                        { quote: "B1.1", score: "4", reason: "example" },
                      ]),
                    ),
                  }
                : {
                    verdict: "revise",
                    findings: [
                      {
                        block: "B1",
                        quote: "fabricated",
                        rule: "test",
                        severity: "warn",
                        reason: "issue",
                      },
                    ],
                  },
            ),
      );
    vi.stubGlobal("fetch", call);
    const receipts: Receipt[] = [];
    const persisted: Receipt[] = [];
    const result = await compose(
      liveInput.parse(data),
      "fake",
      receipts,
      undefined,
      async (receipt) => {
        persisted.push(receipt);
      },
    );
    expect(persisted).toEqual(receipts);
    expect(call).toHaveBeenCalledTimes(2);
    for (const [url, opts] of call.mock.calls) {
      expect(url).toBe("https://api.openai.com/v1/responses");
      expect(
        JSON.parse(z.object({ body: z.string() }).parse(opts).body),
      ).toMatchObject({
        tools: [],
        store: false,
        text: { format: { strict: true } },
      });
    }
    expect(result.draft).toEqual(draft);
    expect(result.verdict).toBe("block");
    expect(result.findings.some((f) => f.rule === "citation")).toBe(true);
    if (mode === "pass") expect(result.uncertain).toBe(false);
    expect(receipts).toHaveLength(mode === "failure" ? 1 : 2);
  },
);

test("rejects deep without consent and quick without text", () => {
  for (const mode of ["deep", "quick"])
    expect(liveInput.safeParse({ ...data, mode }).success).toBe(false);
});
test("comparison flags missing criteria and weak structure without a forced brand", () => {
  const sample = {
    ...draft,
    title: "مقایسه دو گزینه",
    blocks: [
      { ...draft.blocks[0], text: "بیشتر صاحب‌خانه‌ها " + "واژه ".repeat(70) },
    ],
  };
  const rules = writingChecks(sample, liveInput.parse(data)).map((f) => f.rule);
  expect(rules).toEqual(
    expect.arrayContaining(["table", "decision", "length", "meta", "cliche"]),
  );
  sample.blocks[0].text =
    "آرامکس انتخاب کرد\n|معیار|الف|ب|\n|شرح|یک|دو|\n|زمان|پس|پیش|\n|نتیجه|<img>|خیر|";
  expect(toEditor(sample)).toContain("<td>&lt;img&gt;</td>");
  expect(
    writingChecks(sample, liveInput.parse(data)).map((f) => f.rule),
  ).not.toContain("table");
});
test("empty review cannot approve an article", async () => {
  const call = vi
    .fn()
    .mockResolvedValueOnce(
      reply("gpt-5.4", { verdict: "pass", findings: [], ratings: [] }),
    );
  vi.stubGlobal("fetch", call);
  const result = await compose(
    liveInput.parse({ ...data, mode: "quick", existing: draft }),
    "fake",
    [],
  );
  expect(call).toHaveBeenCalledTimes(1);
  expect(result.verdict).toBe("block");
});
test("notification is not consent, patch keeps block identity and review excerpts use actual text", async () => {
  const example = {
    ...draft,
    blocks: [
      {
        ...draft.blocks[0],
        text: "|هزینه اضافه|نامعلوم|وابسته به تأیید شما|\nهزینه اعلام خواهد شد.",
      },
      ...draft.blocks.slice(1),
    ],
  };
  expect(
    writingChecks(example, liveInput.parse(data)).some(
      (f) => f.rule === "consent",
    ),
  ).toBe(true);
  const mock = vi
    .fn()
    .mockResolvedValueOnce(reply("gpt-5.4", draft))
    .mockResolvedValueOnce(
      reply("gpt-5.4-mini", {
        ratings: Object.fromEntries(
          axes.map((axis) => [
            axis,
            { quote: "B1.1", score: "4", reason: "example" },
          ]),
        ),
        verdict: "pass",
        findings: [],
      }),
    );
  vi.stubGlobal("fetch", mock);
  const result = await compose(
    liveInput.parse({
      ...data,
      mode: "patch",
      existing: example,
      parent: crypto.randomUUID(),
      revisionNote: "revise ambiguous language",
    }),
    "fake",
    [],
  );
  expect(result.reviews[0].ratings[0].quote).toBe("intro");
  expect(result.uncertain).toBe(false);
});

test("retains the paid draft and flags an ambiguous critic timeout without replay", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(reply("gpt-5.4", draft))
    .mockRejectedValueOnce(new TypeError("timeout"));
  vi.stubGlobal("fetch", fetcher);
  const receipts: Receipt[] = [];
  const result = await compose(liveInput.parse(data), "fake", receipts);
  expect(result).toMatchObject({
    draft,
    reviewCost: true,
    uncertain: true,
    verdict: "block",
  });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(receipts).toHaveLength(1);
});
