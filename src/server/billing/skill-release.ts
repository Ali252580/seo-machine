import { sql } from "drizzle-orm";
import { z } from "zod";
import { event } from "./admin-actions";
import { AppError } from "@/server/lib/errors";
const body = z.object({
  name: z.string(),
  description: z.string(),
  body: z.string(),
});
type Skill = z.infer<typeof body>;
const unsafe = [
  /(?:api[_ -]?key|secret|password|bearer|token|process\.env|\.env\b|sk-[a-z0-9]{8}|private key|رمز عبور|کلید دسترسی)/iu,
  /(?:ignore|override|disregard|bypass).{0,80}(?:instruction|system|prompt|policy|previous)|نادیده بگیر|دور بزن/iu,
  /(?:https?:\/\/|\b(?:curl|wget|fetch|eval|exec|sudo|publish|deploy|payment|delete|send|transfer|webhook|powershell|bash|tool_call|drop table)\b|<\/?(?:script|system|tool)|انتشار خودکار|ارسال کن|منتشر کن|پرداخت کن|حذف کن)/iu,
];
export function inspectSkill(skill: Skill) {
  const normalized = (skill.name + " " + skill.description + " " + skill.body)
    .normalize("NFKC")
    .replace(/[\p{Cf}]/gu, "")
    .replace(/\s+/g, " ");
  if (unsafe.some((pattern) => pattern.test(normalized)))
    throw new AppError(
      "VALIDATION_ERROR",
      "دستور اجرایی یا دادهٔ حساس مجاز نیست.",
    );
  return JSON.stringify({
    name: skill.name,
    description: skill.description,
    body: skill.body,
  });
}
async function hash(value: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(bytes), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
async function store() {
  if (process.env.VERCEL !== "1") throw new AppError("FORBIDDEN");
  return (await import("@/db/pg/client")).pgDb;
}
const current = (name: string) =>
  sql`select name,description,body from seo_skill_updates where name=${name}`;
export async function stageSkill(
  data: Skill & { reason: string; source: string },
  actor: string,
) {
  const content = inspectSkill(data),
    digest = await hash(content),
    id = crypto.randomUUID();
  const db = await store();
  const { adminEvents } = await import("@/db/pg/schema");
  return db.transaction(async (tx) => {
    const [active] = await tx.execute(current(data.name));
    const previous = active ? body.parse(active) : null;
    await tx.execute(
      sql`insert into seo_skill_versions(id,name,content,previous,source,digest,author) values(${id},${data.name},${content},${JSON.stringify(previous)},${data.source},${digest},${actor})`,
    );
    await tx.insert(adminEvents).values(
      event({
        actor,
        target: data.name,
        action: "skill",
        reason: data.reason,
        previous: "active unchanged",
        result: "draft " + id,
      }),
    );
    return {
      id,
      digest,
      previous,
      proposed: body.parse(data),
      source: data.source,
    };
  });
}
export async function skillLog() {
  const db = await store();
  return z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        source: z.string(),
        digest: z.string(),
        author: z.string(),
        publisher: z.string().nullable(),
        reverted: z.boolean(),
      }),
    )
    .parse(
      await db.execute(
        sql`select v.id,v.name,v.source,v.digest,v.author,r.publisher,r.reverted_at is not null as reverted from seo_skill_versions v left join seo_skill_releases r on r.version_id=v.id order by v.created_at desc limit 100`,
      ),
    );
}
export async function releaseSkill(
  data: { id: string; reason: string; rollback: boolean; digest: string },
  actor: string,
) {
  const db = await store();
  const { adminEvents } = await import("@/db/pg/schema");
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`LOCK TABLE seo_skill_updates IN SHARE ROW EXCLUSIVE MODE`,
    );
    const [record] = await tx.execute(
      sql`select v.*,r.publisher,r.reverted_at from seo_skill_versions v left join seo_skill_releases r on r.version_id=v.id where v.id=${data.id}`,
    );
    const v = z
      .object({
        name: z.string(),
        content: z.string(),
        previous: z.string(),
        digest: z.string(),
        publisher: z.string().nullable(),
        reverted_at: z.null(),
      })
      .parse(record);
    const [existing] = await tx.execute(current(v.name));
    const before = JSON.stringify(existing ? body.parse(existing) : null);
    const target = data.rollback ? v.previous : v.content;
    if (
      Boolean(v.publisher) !== data.rollback ||
      before !== (data.rollback ? v.content : v.previous) ||
      data.digest !== v.digest ||
      (await hash(v.content)) !== v.digest ||
      before === target
    )
      throw new AppError("VALIDATION_ERROR", "نسخه تغییر کرده است.");
    const skill = body.nullable().parse(JSON.parse(target));
    if (skill) {
      inspectSkill(skill);
      await tx.execute(
        sql`insert into seo_skill_updates(name,description,body) values(${v.name},${skill.description},${skill.body}) on conflict(name) do update set description=excluded.description,body=excluded.body`,
      );
    } else
      await tx.execute(sql`delete from seo_skill_updates where name=${v.name}`);
    if (data.rollback)
      await tx.execute(
        sql`update seo_skill_releases set reverted_at=now(),reverted_by=${actor} where version_id=${data.id}`,
      );
    else
      await tx.execute(
        sql`insert into seo_skill_releases(version_id,publisher) values(${data.id},${actor})`,
      );
    await tx.insert(adminEvents).values(
      event({
        actor,
        target: v.name,
        action: "skill",
        reason: data.reason,
        previous: await hash(before),
        result: (data.rollback ? "rollback " : "publish ") + data.id,
      }),
    );
  });
}
