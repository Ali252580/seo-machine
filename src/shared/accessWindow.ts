import { z } from "zod";

export const accessDays = z.union([
  z.literal(1),
  z.literal(7),
  z.literal(30),
  z.literal(90),
]);
export type AccessDays = z.infer<typeof accessDays>;
export type AccessWindow = {
  expiresAt: string | null;
  resumeAt: string | null;
};
export function ruleActive(row: AccessWindow, now: string) {
  return (
    (row.expiresAt === null || row.expiresAt > now) &&
    (row.resumeAt === null || row.resumeAt <= now)
  );
}
export function changeWindow(
  days: AccessDays | undefined,
  useDefault: boolean,
) {
  const now = new Date();
  const until =
    days === undefined
      ? null
      : new Date(
          now.getTime() + accessDays.parse(days) * 86400000,
        ).toISOString();
  return {
    stamp: now.toISOString(),
    expiresAt: useDefault ? null : until,
    resumeAt: useDefault ? until : null,
    details: until ? JSON.stringify({ until, days }) : undefined,
  };
}
