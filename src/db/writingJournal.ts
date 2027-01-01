import { articleOptions, type ArticleOptions } from "@/shared/articleOptions";
import { sql } from "drizzle-orm";
import { getDatabaseProvider } from "./provider";
import { pgDb } from "@/db/pg/client";
import { createHash } from "node:crypto";
import { z } from "zod";
import { planSchema, reference } from "@/shared/editorial";
import { article, type LiveInput } from "@/shared/liveWriting";
type Access = { organizationId: string; projectId: string; userId: string };
const revision = z.object({
  draft: article,
  locked: z.array(z.string()),
  author: z.string(),
  at: z.string(),
});
const receipt = z.object({
  role: z.string(),
  id: z.string(),
  model: z.string(),
  input: z.number(),
  output: z.number(),
  cached: z.number(),
  usd: z.number().finite().nonnegative(),
});
const payload = z.object({
  execution: z.string().optional(),
  expires: z.number().optional(),
  receipts: z.array(receipt).default([]),
  settlement: z.enum(["pending", "review", "settled", "released"]).optional(),
  charged: z.number().optional(),
  pendingResult: z.string().optional(),
  parent: z.string().optional(),
  patchedBy: z.string().optional(),
  version: z.number(),
  phase: z.string(),
  cancelled: z.boolean(),
  history: z.array(revision),
  events: z.array(z.object({ phase: z.string(), at: z.string() })),
  result: z.string().optional(),
  plan: planSchema.optional(),
  references: z.array(reference).optional(),
  skills: z.string().optional(),
  sources: z.string(),
  title: z.string(),
  keyword: z.string(),
  brief: z.string(),
  policy: z.string(),
});
type Run = z.infer<typeof payload>;
const now = () => new Date().toISOString();
const fingerprint = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
async function setup() {
  await pgDb.transaction(async (t) => {
    await t.execute(sql`SELECT pg_advisory_xact_lock(58002291)`);
    const [row] = await t.execute<{ present: boolean }>(
      sql`SELECT to_regclass('writing_runs_v2') IS NOT NULL as present`,
    );
    if (row?.present) return;
    await t.execute(
      sql`CREATE TABLE writing_runs_v2 (scope text NOT NULL,run_id text NOT NULL, digest text NOT NULL,body text NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(scope,run_id))`,
    );
    await t.execute(sql`ALTER TABLE writing_runs_v2 ENABLE ROW LEVEL SECURITY`);
    await t.execute(sql`ALTER TABLE writing_runs_v2 FORCE ROW LEVEL SECURITY`);
    await t.execute(
      sql`CREATE POLICY writing_scope_v2 ON writing_runs_v2 USING(scope=current_setting('app.writing_scope',true)) WITH CHECK(scope=current_setting('app.writing_scope',true))`,
    );
  });
}
export function journal(a: Access, id: string) {
  if (getDatabaseProvider() !== "postgres") throw Error("unsupported");
  const scope = fingerprint([a.organizationId, a.projectId, a.userId]);
  async function transact(
    action?: (run: Run) => void,
    initial?: LiveInput,
    execution?: string,
    skills?: string,
  ) {
    if (initial) await setup();
    return pgDb.transaction(async (t) => {
      await t.execute(
        sql`SELECT set_config('app.writing_scope',${scope},true)`,
      );
      let created = false;
      if (initial) {
        const body: Run = {
          parent: initial.parent,
          execution,
          expires: Date.now() + 6 * 60_000,
          receipts: [],
          settlement: "pending",
          version: 0,
          phase: "reserved",
          cancelled: false,
          history: [],
          events: [{ phase: "reserved", at: now() }],
          policy: "openai-responses-2.3",
          skills,
          plan: initial.plan,
          references: initial.sources,
          title: initial.title,
          keyword: initial.keyword,
          brief: initial.brief,
          sources: initial.sources.map((s) => s.url + " " + s.note).join("\n"),
        };
        const rows = await t.execute(
          sql`INSERT INTO writing_runs_v2(scope,run_id,digest,body) VALUES(${scope},${id},${fingerprint(initial)},${JSON.stringify(body)}) ON CONFLICT DO NOTHING RETURNING run_id`,
        );
        created = rows.length === 1;
      }
      const [row] = await t.execute<{ digest: string; body: string }>(
        sql`SELECT digest,body FROM writing_runs_v2 WHERE scope=${scope} AND run_id=${id} FOR UPDATE`,
      );
      if (!row) throw Error("missing");
      if (initial && row.digest !== fingerprint(initial))
        throw Error("conflict");
      const run = payload.parse(JSON.parse(row.body));
      if (action) {
        action(run);
        if (run.history.length > 100 || JSON.stringify(run).length > 3000000)
          throw Error("capacity");
        await t.execute(
          sql`UPDATE writing_runs_v2 SET body=${JSON.stringify(run)},updated_at=now() WHERE scope=${scope} AND run_id=${id}`,
        );
      }
      return { run, created };
    });
  }
  return {
    start: (input: LiveInput, execution: string, skills?: string) =>
      transact(undefined, input, execution, skills),
    checkpoint: (execution: string, value: z.infer<typeof receipt>) =>
      transact((r) => {
        if (execution !== r.execution || r.settlement !== "pending")
          throw Error("stale");
        if (!r.receipts.some((x) => x.id === value.id)) r.receipts.push(value);
        r.expires = Date.now() + 6 * 60_000;
      }),
    pending: (execution: string, body: string) =>
      transact((r) => {
        if (r.execution !== execution || r.settlement !== "pending")
          throw Error("stale");
        r.pendingResult = body;
      }),
    settle: (
      execution: string,
      status: "review" | "settled" | "released",
      charged: number,
    ) =>
      transact((r) => {
        if (r.execution !== execution) throw Error("stale");
        if (r.settlement === "settled" || r.settlement === "released") return;
        r.settlement = status;
        r.charged = charged;
      }),
    reservePatch: (input: LiveInput) =>
      transact((run) => {
        const latest = run.history.at(-1);
        if (
          run.parent ||
          run.patchedBy ||
          !run.result ||
          run.version !== 1 ||
          !latest ||
          (input.target
            ? latest.locked.includes(input.target.block)
            : !!latest.locked.length) ||
          fingerprint(run.plan ?? null) !== fingerprint(input.plan ?? null) ||
          (run.references &&
            fingerprint(run.references) !== fingerprint(input.sources)) ||
          run.brief !== input.brief ||
          fingerprint(latest.draft) !== fingerprint(input.existing) ||
          run.title !== input.title ||
          run.keyword !== input.keyword ||
          run.sources !==
            input.sources.map((s) => s.url + " " + s.note).join("\n")
        )
          throw Error("stale");
        run.patchedBy = input.requestId;
      }),
    get: async () => {
      const { run } = await transact();
      if (
        run.expires &&
        run.expires < Date.now() &&
        !run.result &&
        !run.cancelled &&
        run.phase !== "paused"
      ) {
        run.phase = "paused";
        if (run.settlement === "pending") run.settlement = "review";
      }
      return run;
    },
    cancel: () =>
      transact((run) => {
        if (!run.result && !run.cancelled) {
          run.cancelled = true;
          run.events.push({ phase: "cancel", at: now() });
        }
      }),
    step: async (
      phase: string,
      draft?: z.infer<typeof article>,
      result?: string,
    ) => {
      const { run } = await transact((r) => {
        r.phase = r.cancelled ? "cancelled" : phase;
        r.events.push({ phase: r.phase, at: now() });
        if (draft && !r.history.length) {
          r.history.push({
            draft,
            locked:
              r.plan?.outline.filter((o) => o.locked).map((o) => o.id) ?? [],
            author: a.userId,
            at: now(),
          });
          r.version = 1;
        }
        if (result && !r.cancelled) {
          // The critic checkpoint is provisional. Version 1 must equal the delivered
          // draft for patch conflict checks, recovery and subsequent human edits.
          if (!r.result && draft && r.version === 1) r.history[0].draft = draft;
          r.result = result;
          r.pendingResult = undefined;
        }
      });
      return !run.cancelled;
    },
    edit: async (
      base: number,
      change:
        | { block: string; before: string; after: string; lock: boolean }
        | { restore: number },
    ) =>
      (
        await transact((r) => {
          if (!r.result || !r.version || base !== r.version)
            throw Error("stale");
          const prior = r.history[base - 1];
          const next = structuredClone(prior);
          if ("restore" in change) {
            const earlier = r.history[change.restore - 1];
            if (!earlier) throw Error("missing");
            if (!next.locked.includes("meta"))
              next.draft.meta = earlier.draft.meta;
            for (const b of next.draft.blocks)
              if (!next.locked.includes(b.id))
                b.text =
                  earlier.draft.blocks.find((p) => p.id === b.id)?.text ??
                  b.text;
          } else {
            const block =
              change.block === "meta"
                ? { id: "meta", text: next.draft.meta }
                : next.draft.blocks.find((b) => b.id === change.block);
            if (
              !block ||
              block.text !== change.before ||
              (next.locked.includes(block.id) && change.after !== block.text)
            )
              throw Error("stale");
            if (block.id === "meta") next.draft.meta = change.after;
            else block.text = change.after;
            next.locked = next.locked.filter((key) => key !== block.id);
            if (change.lock) next.locked.push(block.id);
          }
          next.author = a.userId;
          next.at = now();
          r.history.push(next);
          r.version++;
          r.phase = "edited";
          r.events.push({ phase: "edited", at: now() });
        })
      ).run,
  };
}

// Separate RLS namespace for project defaults. Individual runs stay user-scoped.
export async function writingDefaults(a: Access, options?: ArticleOptions) {
  if (getDatabaseProvider() !== "postgres") return null;
  if (options) await setup();
  const scope = fingerprint([
    "article-preferences-v1",
    a.organizationId,
    a.projectId,
    "shared",
  ]);
  return pgDb.transaction(async (t) => {
    if (!options) {
      const [found] = await t.execute<{ present: boolean }>(
        sql`SELECT to_regclass('writing_runs_v2') IS NOT NULL as present`,
      );
      if (!found?.present) return null;
    }
    await t.execute(sql`SELECT set_config('app.writing_scope',${scope},true)`);
    if (options) {
      await t.execute(
        sql`INSERT INTO writing_runs_v2(scope,run_id,digest,body) VALUES(${scope},'defaults',${fingerprint(options)},${JSON.stringify(options)}) ON CONFLICT(scope,run_id) DO UPDATE SET body=excluded.body,digest=excluded.digest,updated_at=now()`,
      );
      return options;
    }
    const [row] = await t.execute<{ body: string }>(
      sql`SELECT body FROM writing_runs_v2 WHERE scope=${scope} AND run_id='defaults'`,
    );
    return row ? articleOptions.parse(JSON.parse(row.body)) : null;
  });
}

export async function researchRecord(
  a: Access,
  id: string,
  query: string,
  update?: object,
) {
  if (getDatabaseProvider() !== "postgres") throw Error("unsupported");
  if (!update) await setup();
  const scope = fingerprint([
    "article-research-v1",
    a.organizationId,
    a.projectId,
    a.userId,
  ]);
  const digest = fingerprint(query);
  return pgDb.transaction(async (t) => {
    await t.execute(sql`SELECT set_config('app.writing_scope',${scope},true)`);
    if (update) {
      await t.execute(
        sql`UPDATE writing_runs_v2 SET body=${JSON.stringify(update)},updated_at=now() WHERE scope=${scope} AND run_id=${id} AND digest=${digest}`,
      );
      return;
    }
    const created = await t.execute(
      sql`INSERT INTO writing_runs_v2(scope,run_id,digest,body) VALUES(${scope},${id},${digest},'{"state":"started"}') ON CONFLICT DO NOTHING RETURNING run_id`,
    );
    if (created.length) return;
    const [row] = await t.execute<{ body: string }>(
      sql`SELECT body FROM writing_runs_v2 WHERE scope=${scope} AND run_id=${id} AND digest=${digest}`,
    );
    if (!row) throw Error("stale");
    return row.body;
  });
}
