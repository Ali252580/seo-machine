import { it, expect, vi } from "vitest";
import { tool, generateText } from "ai";
import { z } from "zod";
import { automaticSkills } from "@/shared/automaticSkills";
import { initialTool } from "./reviewEvidence";
import { getTextModel } from "@/server/lib/text-model";
import { automaticSkillTools } from "./automaticSkillTools";
import { getActiveSamSkillSource } from "./samSkills";
import { buildSamMcpTools } from "./samChatTools";
import { MCP_SCOPE } from "@/lib/oauth-resource";
import { pageKey, selectedPages } from "./setupPages";

vi.mock("cloudflare:workers", () => ({
  env: {},
  DurableObject: class {
    kind = "mock";
  },
}));
const all = buildSamMcpTools(
  {
    userId: "test",
    userEmail: "test@example.org",
    organizationId: "test",
    role: "owner",
    orgScope: "pinned",
    scopes: [MCP_SCOPE],
    clientId: null,
    baseUrl: "https://example.org",
  },
  { id: "test", domain: "example.org" },
);
it.each(automaticSkills)(
  "loads $name with read-only tools",
  async ({ name }) => {
    const instructions = await (await getActiveSamSkillSource()).load(name);
    expect(instructions?.body.length).toBeGreaterThan(50);
    const tools = automaticSkillTools(all, name, async () => {}, []);
    expect(Object.keys(tools).length).toBeGreaterThan(1);
    expect(
      Object.keys(tools).some((t) =>
        /^(save|update|create|run|delete)_/.test(t),
      ),
    ).toBe(false);
  },
);
it("serializes concurrent calls, records failures and stops at four", async () => {
  const used: string[] = [];
  const failures = new Set<string>();
  const exec = vi.fn(async () => ({ connected: false }));
  const t = automaticSkillTools(
    {
      get_search_console_performance: tool({
        inputSchema: z.object({}),
        execute: exec,
      }),
    },
    "seo-coach",
    async () => {},
    used,
    failures,
  );
  await Promise.all(
    Array.from({ length: 5 }, async (_, i) => {
      await t.get_search_console_performance.execute!(
        {},
        { toolCallId: String(i), messages: [] },
      );
    }),
  );
  expect(exec).toHaveBeenCalledTimes(4);
  expect(used.length).toBe(4);
  expect(failures.has("get_search_console_performance")).toBe(true);
});
it("accepts only distinct IDs from real pages and rejects unrelated addresses", () => {
  expect(pageKey("https://another.example/", "site.test")).toBe("");
  expect(pageKey("https://site.test:1234/x", "site.test")).toBe("");
  expect(pageKey("https://www.site.test/service/", "site.test")).toBe(
    "/service",
  );
  const pages = [
    { url: "https://site.test/service", title: "test", excerpt: "" },
  ];
  expect(
    selectedPages(
      JSON.stringify({
        pages: [
          { id: 0, role: "money" },
          { id: 5, role: "hub" },
          { id: 0, role: "spoke" },
        ],
      }),
      pages,
    ),
  ).toHaveLength(1);
});
it.skipIf(process.env.SEO_SKILLS_API_TEST !== "1")(
  "checks real OpenAI acceptance of each tool schema without executing any tools",
  async () => {
    const cfg = await getTextModel();
    if (cfg?.provider !== "openai") throw Error("OpenAI missing");
    for (const { name } of automaticSkills) {
      const tools = automaticSkillTools(
        all,
        name,
        async () => {
          throw Error("no tool execution");
        },
        [],
      );
      const schemas = Object.fromEntries(
        Object.entries(tools).map(([k, t]) => [
          k,
          { ...t, execute: undefined },
        ]),
      );
      try {
        const result = await generateText({
          model: cfg.model("low", "review"),
          tools: schemas,
          toolChoice: initialTool[name]
            ? { type: "tool", toolName: initialTool[name] }
            : "required",
          prompt:
            "Pick a read tool to start " +
            name +
            " for example.org, with no external actions.",
          maxRetries: 0,
          maxOutputTokens: 180,
        });
        console.log(
          name,
          result.finishReason,
          result.toolCalls.map((t) => t.toolName),
        );
        expect(result.toolCalls.length).toBeGreaterThan(0);
      } catch (e) {
        console.log(
          name,
          e instanceof Error ? e.message.slice(0, 200) : "error",
        );
        expect.soft(false, name).toBe(true);
      }
    }
  },
  170000,
);
