import { z } from "zod";
import { reasonSchema } from "./adminActions";
import { viewFilters } from "./growth";
const id = z.string().trim().min(1).max(255);
const role = z.enum(["member", "admin"]);
const base = z.object({ org: id, reason: reasonSchema });
export const teamCommand = z.discriminatedUnion("op", [
  base.extend({
    op: z.literal("invite"),
    email: z.string().trim().toLowerCase().max(254).email(),
    role,
  }),
  base.extend({ op: z.literal("cancel"), id }),
  base.extend({ op: z.literal("change"), uid: id, expected: role }),
  base.extend({ op: z.literal("remove"), uid: id, expected: role }),
  base.extend({
    op: z.literal("transfer"),
    uid: id,
    expected: role,
    source: id,
  }),
  base.extend({ op: z.literal("withdraw"), id }),
]);
export const answerSchema = z.object({
  org: id,
  id: z.uuid(),
  accept: z.boolean(),
});
export const exportSchema = z.object({
  filters: viewFilters,
  range: z.object({ from: z.string().max(10), to: z.string().max(10) }),
});
export const readSchema = z.object({
  id: z.uuid(),
  part: z.number().int().min(0).optional(),
});
export type Command = z.infer<typeof teamCommand>;
export type Actor = {
  userId: string;
  userEmail: string;
  emailVerified: boolean;
};
export const partSize = 250;
export const teamLabels = {
  invite: "دعوت عضو",
  cancel: "لغو دعوت",
  change: "تغییر نقش سازمانی",
  remove: "حذف عضویت",
  transfer: "پیشنهاد انتقال مالکیت",
  withdraw: "لغو انتقال مالکیت",
  accept: "پذیرش مالکیت",
  decline: "رد مالکیت",
};
