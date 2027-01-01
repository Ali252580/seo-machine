import { z } from "zod";
import { coverKey, mediaSlots } from "@/shared/articleMediaSlots";
import { AppError } from "@/server/lib/errors";
const photoUrl = z
  .string()
  .url()
  .max(2048)
  .regex(/^https?:\/\//i);
export const draftPhotosSchema = z
  .array(
    z.object({
      key: z.string().min(1).max(1024),
      id: z.number().int().positive(),
      url: photoUrl,
      alt: z.string().trim().max(250).optional(),
      caption: z.string().trim().max(250).optional(),
      description: z.string().trim().max(500).optional(),
    }),
  )
  .max(50);
export type DraftPhotos = z.infer<typeof draftPhotosSchema>;
const librarySchema = z.array(
  z.object({
    id: z.number().int().positive(),
    source_url: photoUrl,
    mime_type: z.enum(["image/jpeg", "image/png", "image/webp"]),
    alt_text: z.string().trim().min(1).max(250),
  }),
);
function escapeAttribute(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

// Called only after validating the original text. Resolve every attachment from
// this project's own WordPress REST API before constructing any markup.
export async function attachDraftPhotos(
  content: string,
  photos: DraftPhotos,
  read: (path: string) => Promise<unknown>,
) {
  if (!photos.length) return { content };
  const ids = [...new Set(photos.map((p) => p.id))];
  const query = new URLSearchParams({
    include: ids.join(","),
    per_page: String(ids.length),
    media_type: "image",
    _fields: "id,source_url,mime_type,alt_text",
  });
  const result = librarySchema.safeParse(await read("media?" + query));
  const reject = () =>
    new AppError(
      "VALIDATION_ERROR",
      "جای تصویر یا مشخصات آن در کتابخانهٔ رسانهٔ همین سایت را بررسی کنید.",
    );
  if (!result.success) throw reject();
  const byKey = new Map(photos.map((p) => [p.key, p]));
  if (byKey.size !== photos.length) throw reject();
  let body = content;
  const slots = mediaSlots(content);
  for (let index = slots.length - 1; index >= 0; index--) {
    const slot = slots[index];
    const requested = byKey.get(slot.key);
    if (!requested) continue;
    const media = result.data.find(
      (m) => m.id === requested.id && m.source_url === requested.url,
    );
    if (!media) throw reject();
    byKey.delete(slot.key);
    if (slot.key === coverKey) continue;
    const figure =
      '<figure class="wp-block-image"><img class="wp-image-' +
      media.id +
      '" src="' +
      escapeAttribute(media.source_url) +
      '" alt="' +
      escapeAttribute(requested.alt || media.alt_text) +
      '" loading="lazy">' +
      (requested.caption
        ? "<figcaption>" + escapeAttribute(requested.caption) + "</figcaption>"
        : "") +
      "</figure>";
    body = body.slice(0, slot.offset) + figure + body.slice(slot.offset);
  }
  if (byKey.size) throw reject();
  return {
    content: body,
    featured_media: photos.find((p) => p.key === coverKey)?.id,
  };
}
