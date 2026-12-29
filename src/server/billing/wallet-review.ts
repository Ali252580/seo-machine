import { eq } from "drizzle-orm";
import { db } from "@/db";
import { member, organization, user } from "@/db/schema";
import { compareWallet, walletRows } from "./recovery";

export async function walletReview() {
  const [accounts, people, balances] = await Promise.all([
    db
      .select({ id: organization.id, name: organization.name })
      .from(organization),
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        org: member.organizationId,
      })
      .from(user)
      .leftJoin(member, eq(member.userId, user.id)),
    walletRows(),
  ]);
  const wallets = new Map(
    balances.map((row) => [row.id, compareWallet(row)] as const),
  );
  const groups = new Map<string, typeof people>();
  const unassigned: typeof people = [];
  for (const person of people) {
    if (!person.org) {
      unassigned.push(person);
      continue;
    }
    const group = groups.get(person.org) ?? [];
    group.push(person);
    groups.set(person.org, group);
  }
  return {
    reconciliation: accounts.map((org) => ({
      ...org,
      members: groups.get(org.id) ?? [],
      ledger: wallets.get(org.id) ?? null,
    })),
    unassigned,
  };
}
export type WalletReview = Awaited<ReturnType<typeof walletReview>>;
