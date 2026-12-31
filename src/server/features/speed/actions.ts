import { sort } from "remeda";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { projectContextSections as records } from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import { decisionEntry, decisionKey } from "../sam/decisionStore";
import { digest } from "../sam/auditValidity";
import { diagnose } from "@/shared/speed/diagnosis";
import type { Shot, Lab } from "@/shared/speed/model";
import { comparable } from "@/shared/speed/monitor";
import { raw, shots, speedDecisions, type Scope } from "./storage";
import type { z } from "zod";
type Entry = z.infer<typeof decisionEntry>;
const actionId = (s: Scope, shot: Shot, finding: string) =>
  digest([s.id, s.stamp, shot.page.id, shot.device, finding]);
async function write(
  s: Scope,
  id: string,
  fn: (d: Entry | null) => Entry | null,
) {
  const key = decisionKey(id);
  for (let i = 0; i < 7; i++) {
    const before = await raw(s.id, key);
    const d = before ? decisionEntry.parse(JSON.parse(before)) : null;
    if (d && d.speed?.scope !== s.stamp) throw new AppError("FORBIDDEN");
    const v = fn(d);
    if (!v) return;
    const data = {
      projectId: s.id,
      key,
      content: JSON.stringify(decisionEntry.parse(v)),
      updatedBy: "user" as const,
      updatedAt: new Date().toISOString(),
    };
    const rows = before
      ? await db
          .update(records)
          .set(data)
          .where(
            and(
              eq(records.projectId, s.id),
              eq(records.key, key),
              eq(records.content, before),
            ),
          )
          .returning({ k: records.key })
      : await db
          .insert(records)
          .values(data)
          .onConflictDoNothing()
          .returning({ k: records.key });
    if (rows.length) return;
  }
  throw new AppError("CONFLICT");
}
type Proof = { shot: string; finding: string };
export async function saveActions(s: Scope, proof: Proof[], actor: string) {
  const results = await shots(
    s,
    proof.map((p) => p.shot),
  );
  const items = proof.map((p) => {
    const shot = results.find((r) => r.id === p.shot);
    const f = shot?.lab?.findings.find((i) => i.id === p.finding);
    if (!shot || !f || !["complete", "partial"].includes(shot.phase))
      throw new AppError("NOT_FOUND");
    return { shot, f };
  });
  const first = items[0];
  if (
    !first ||
    items.some(
      (i) => i.f.id !== first.f.id || i.shot.device !== first.shot.device,
    )
  )
    throw new AppError("VALIDATION_ERROR");
  const group =
    items.length > 1
      ? digest([
          s.stamp,
          first.f.id,
          first.shot.device,
          sort(
            results.map((r) => r.id),
            (a, b) => a.localeCompare(b),
          ),
        ])
      : undefined;
  for (const { shot, f } of items) {
    const id = actionId(s, shot, f.id);
    await write(s, id, (old) => {
      const at = new Date().toISOString();
      const active =
        old && !["cancelled", "verified", "rejected"].includes(old.state);
      const evidence = [...new Set([...(old?.speed?.proof ?? []), shot.id])];
      const speed = {
        scope: s.stamp,
        page: shot.page.id,
        device: shot.device,
        finding: f.id,
        proof: evidence,
        group: group ?? old?.speed?.group,
      };
      if (active) return { ...old, speed };
      const event = { state: "pending" as const, actor, at };
      return {
        ...event,
        id,
        page: shot.page.url,
        title: diagnose(f).place + " · " + diagnose(f).title,
        brief: diagnose(f).action + " " + diagnose(f).caption,
        baseline: shot.id,
        kpi: "speed",
        rule: f.rule,
        speed,
        revision: (old?.revision ?? 0) + 1,
        log: [...(old?.log ?? []), event],
      };
    });
  }
}
/** @public Used by the evidence regression suite. */
export function observation(before: Lab, next: Lab, rule: string, id: string) {
  if (!comparable(before, next)) return "قابل مقایسه نیست";
  if (next.findings.some((f) => f.id === id)) return "ایراد همچنان دیده شد";
  if (next.passed.some((r) => r === rule)) return "در بازآزمایی دیده نشد";
  return "شاهد کافی برای تأیید رفع مشکل وجود ندارد";
}
export async function attachEvidence(s: Scope, shot: Shot) {
  if (!shot.lab || shot.cached) return;
  const lab = shot.lab;
  const actions = (await speedDecisions(s)).filter(
    (a) =>
      a.speed.page === shot.page.id &&
      a.speed.device === shot.device &&
      !["cancelled", "verified", "rejected"].includes(a.state),
  );
  for (const a of actions) {
    const [before] = await shots(s, [await readBaseline(s, a.id)]);
    await write(s, a.id, (d) => {
      if (
        !d?.speed ||
        !before?.lab ||
        d.speed.proof.includes(shot.id) ||
        ["verified", "cancelled", "rejected"].includes(d.state)
      )
        return null;
      const note = observation(before.lab, lab, d.rule ?? "", d.speed.finding);
      return {
        ...d,
        revision: d.revision + 1,
        observation:
          d.state === "verifying" && Date.parse(shot.at) >= Date.parse(d.at)
            ? note
            : d.observation,
        speed: { ...d.speed, proof: [...d.speed.proof, shot.id] },
      };
    });
  }
}
async function readBaseline(s: Scope, id: string) {
  return decisionEntry.parse(
    JSON.parse((await raw(s.id, decisionKey(id))) ?? "null"),
  ).baseline;
}
export async function changeAction(
  s: Scope,
  id: string,
  revision: number,
  actor: string,
  op: "assign" | "done" | "verify" | "cancel",
) {
  await write(s, id, (old) => {
    if (
      !old?.speed ||
      revision !== old.revision ||
      ["verified", "cancelled", "rejected"].includes(old.state)
    )
      throw new AppError("CONFLICT");
    if (
      (op === "assign" && old.state !== "pending") ||
      (op === "done" && old.state !== "assigned") ||
      (op === "verify" &&
        (old.state !== "verifying" ||
          old.observation !== "در بازآزمایی دیده نشد"))
    )
      throw new AppError("CONFLICT");
    const state = {
      assign: "assigned",
      done: "verifying",
      cancel: "cancelled",
      verify: "verified",
    } as const;
    const event = { actor, state: state[op], at: new Date().toISOString() };
    return {
      ...old,
      ...event,
      revision: revision + 1,
      log: [...old.log, event],
    };
  });
}
