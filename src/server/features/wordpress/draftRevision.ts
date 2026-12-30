import { z } from "zod";
import { digest } from "../sam/auditValidity";
import { AppError } from "@/server/lib/errors";
export const draft = z.object({
  id: z.number().int().positive(),
  status: z.literal("draft"),
  title: z.string().max(512),
  content: z.string().max(120000),
  modified: z.string(),
  site: z.string(),
});
type Draft = z.infer<typeof draft>;
type Change = Pick<Draft, "title" | "content">;
export const version = (value: Draft) => digest(draft.parse(value));
export async function changeDraft(input: {
  expected: string;
  approved: boolean;
  next: Change;
  read: () => Promise<Draft>;
  write: (next: Change & { status: "draft" }) => Promise<Draft>;
}) {
  if (!input.approved) throw new AppError("FORBIDDEN");
  const before = draft.parse(await input.read());
  if (version(before) !== input.expected) throw new AppError("CONFLICT");
  const after = draft.parse(
    await input.write({
      title: input.next.title,
      content: input.next.content,
      status: "draft",
    }),
  );
  if (before.site !== after.site || before.id !== after.id)
    throw new AppError("CONFLICT");
  return { before, after };
}
