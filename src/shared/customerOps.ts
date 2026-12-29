import { z } from "zod";
import { reasonSchema } from "./adminActions";
const id = z.string().trim().min(1).max(255);
export const categories = {
  connection: "اتصال گوگل",
  audit: "ممیزی",
  rank: "رتبه",
  billing: "اعتبار",
  other: "سایر",
};
export const statuses = {
  open: "باز",
  waiting: "در انتظار مشتری",
  resolved: "حل‌شده",
};
export const ticketSchema = z.object({
  customer: id,
  id: z.uuid(),
  version: z.number().int().min(0),
  category: z.enum(["connection", "audit", "rank", "billing", "other"]),
  status: z.enum(["open", "waiting", "resolved"]),
  assigned: id,
  reference: z
    .string()
    .trim()
    .max(128)
    .regex(/^[a-zA-Z0-9._:-]*$/),
  reason: reasonSchema,
});
export const capSchema = z.object({
  org: id,
  scope: z.enum(["org", "project", "user"]),
  subject: id,
  amount: z.number().int().min(0).max(2147483647).nullable(),
  reason: reasonSchema,
});
export type Cap = z.infer<typeof capSchema>;
export type Ticket = z.infer<typeof ticketSchema>;
export const capKey = (c: Pick<Cap, "org" | "scope" | "subject">) =>
  JSON.stringify([c.org, c.scope, c.subject]);
