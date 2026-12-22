import { validateArticleHtml } from "@/server/features/wordpress/articleHtml";
import { mediaSlots, coverKey } from "./articleMedia";
import { z } from "zod";

const textWidget = z.object({
  widgetType: z.literal("text-editor"),
  settings: z.object({ editor: z.string() }),
});
const mediaSchema = z.object({
  id: z.number().int().positive(),
  url: z
    .string()
    .url()
    .regex(/^https?:\/\//i),
  alt: z.string().max(250).optional(),
});
type Media = z.infer<typeof mediaSchema>;
const imageWidget = z.object({
  widgetType: z.literal("image"),
  settings: z.object({
    image: mediaSchema,
  }),
});

const elementId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 8);
function widget(
  id: string,
  widgetType: string,
  settings: Record<string, unknown>,
) {
  return {
    id,
    elType: "widget",
    widgetType,
    isInner: false,
    settings,
    elements: [],
  };
}

/** A portable Elementor template; importing it never replaces an existing page. */
export function buildElementorTemplate(input: {
  title: string;
  kind: "page" | "post";
  content: string;
  image?: Media;
  sections?: Record<string, Media>;
}) {
  validateArticleHtml(input.content);
  if (!input.title.trim() || !input.content.trim())
    throw new Error("عنوان و متن مقاله لازم است.");
  const elements: ReturnType<typeof widget>[] = [];
  const addImage = (image: Media) =>
    elements.push(
      widget(elementId(), "image", {
        image: mediaSchema.parse(image),
        image_size: "full",
      }),
    );
  const addText = (editor: string) =>
    elements.push(widget(elementId(), "text-editor", { editor }));
  if (input.image) addImage(input.image);
  let start = 0;
  for (const slot of mediaSlots(input.content).slice(1)) {
    const media = input.sections?.[slot.key];
    if (!media?.url) continue;
    addText(input.content.slice(start, slot.offset));
    addImage(media);
    start = slot.offset;
  }
  if (start < input.content.length) addText(input.content.slice(start));
  return {
    title: input.title.trim(),
    type: input.kind,
    version: "0.4",
    page_settings: [],
    content: [
      {
        id: elementId(),
        elType: "container",
        isInner: false,
        settings: [],
        elements,
      },
    ],
  };
}

/** Accept only this editor's small template subset, never discard unknown widgets. */
export function readElementorTemplate(json: string) {
  const value: unknown = JSON.parse(json);
  const template = z
    .object({
      title: z.string().min(1),
      type: z.enum(["page", "post"]),
      content: z.tuple([
        z.object({
          elType: z.literal("container"),
          elements: z.array(z.unknown()),
        }),
      ]),
    })
    .parse(value);
  const widgets = template.content[0].elements;
  const first = imageWidget.safeParse(widgets[0]);
  let content = "";
  const placements = new Map<number, Media>();
  for (const item of widgets.slice(first.success ? 1 : 0)) {
    const text = textWidget.safeParse(item);
    if (text.success) {
      validateArticleHtml(text.data.settings.editor);
      content += text.data.settings.editor;
      continue;
    }
    const image = imageWidget.safeParse(item);
    if (!image.success || !content || placements.has(content.length))
      throw new Error("Unexpected Elementor widget");
    placements.set(content.length, image.data.settings.image);
  }
  if (!content.trim()) throw new Error("Missing text");
  validateArticleHtml(content);
  const sections: Record<string, Media> = {};
  for (const slot of mediaSlots(content)) {
    const image = placements.get(slot.offset);
    if (image && slot.key !== coverKey) sections[slot.key] = image;
  }
  if (placements.size !== Object.keys(sections).length)
    throw new Error("Unmatched image");
  return {
    title: template.title,
    kind: template.type,
    content,
    image: first.success ? first.data.settings.image : null,
    sections,
  };
}
