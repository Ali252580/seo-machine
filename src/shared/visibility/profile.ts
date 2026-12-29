import { z } from "zod";
export const clean = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/ي|ى/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u064B-\u065Fـ]/g, "")
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
    .replace(/[\s‌]+/g, " ")
    .trim();
const text = z
  .string()
  .trim()
  .min(1)
  .max(140)
  .regex(/^[^<>\r\n]+$/);
const link = z.string().trim().max(512).url();
export const profileSchema = z.object({
  name: text,
  latin: text.or(z.literal("")),
  aliases: z.array(text).max(15),
  locale: text,
  market: text,
  activity: text,
  description: z
    .string()
    .trim()
    .min(1)
    .max(600)
    .regex(/^[^<>]+$/),
  about: link.or(z.literal("")),
  contact: link.or(z.literal("")),
  services: z.array(text).max(20),
  regions: z.array(text).max(20),
  social: z.array(link).max(10),
  competitors: z.array(z.object({ name: text, domain: text })).max(15),
  pages: z
    .array(
      z.object({
        url: link,
        topic: text,
        question: text.or(z.literal("")),
        answer: z.string().trim().max(600).optional(),
      }),
    )
    .max(47),
  confirmed: z.literal(true),
});
export type Profile = z.infer<typeof profileSchema>;
export const names = (p: Profile) =>
  [p.name, p.latin, ...p.aliases].filter(Boolean);
export function ambiguous(p: Profile) {
  const own = names(p).map(clean);
  return p.competitors.filter((c) =>
    own.some((n) => clean(c.name).includes(n) || n.includes(clean(c.name))),
  );
}
