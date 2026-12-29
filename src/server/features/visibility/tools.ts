import { AppError } from "@/server/lib/errors";
import { sha256Hex } from "@/server/lib/audit/ids";
import { report } from "./audits";
import { append, current } from "./store";
import type { Scope } from "./scope";
import { artifacts } from "./artifacts";
export async function tools(c: Scope, id: string) {
  if (!c.manage) throw new AppError("FORBIDDEN");
  const p = await current(c),
    r = await report(c, id);
  if (!p || r.profile !== p.id) throw new AppError("CONFLICT");
  const files = artifacts(p.profile, p.at, r, c.host);
  await append(
    c,
    "artifact",
    "file:" + crypto.randomUUID(),
    { audit: id, profile: p.id, hash: await sha256Hex(JSON.stringify(files)) },
    p.version,
  );
  return files;
}
