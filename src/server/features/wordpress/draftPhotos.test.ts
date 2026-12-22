import { it, expect, vi } from "vitest";
import { attachDraftPhotos } from "./draftPhotos";
import { mediaSlots } from "@/shared/articleMediaSlots";
const content =
  "<p>شروع</p><h2>فضای نشستن</h2><p>نیمکت</p><h2>گیاهان</h2><p>گلدان</p>";
const photos = mediaSlots(content).map(({ key }, i) => ({
  key,
  id: i + 1,
  url: "https://example.org/" + i + ".webp",
}));
const library = photos.map(({ id, url }) => ({
  id,
  source_url: url,
  mime_type: "image/webp",
  alt_text: 'گیاه "سبز" <برگ>',
}));
it("resolves all media in one request and inserts only approved media after each correct paragraph", async () => {
  const read = vi.fn(async () => library);
  const article = await attachDraftPhotos(content, photos, read);
  expect(read).toHaveBeenCalledTimes(1);
  expect(article.featured_media).toBe(1);
  expect(article.content).toMatch(
    /نیمکت<\/p><figure[^>]*><img class="wp-image-2"/,
  );
  expect(article.content).toMatch(
    /گلدان<\/p><figure[^>]*><img class="wp-image-3"/,
  );
  expect(article.content).not.toContain("wp-image-1");
  expect(article.content).toContain("&quot;سبز&quot; &lt;برگ&gt;");
});
it("rejects stale locations, forged URLs and unconfirmed media and leaves plain drafts alone", async () => {
  const read = vi.fn(async () => library);
  expect(await attachDraftPhotos(content, [], read)).toEqual({ content });
  expect(read).not.toHaveBeenCalled();
  await expect(
    attachDraftPhotos(
      content,
      [{ ...photos[1], url: "https://another.site/file.jpg" }],
      read,
    ),
  ).rejects.toThrow();
  await expect(
    attachDraftPhotos("<p>متن تازه</p>", photos, read),
  ).rejects.toThrow();
  await expect(
    attachDraftPhotos(content, photos, async () => []),
  ).rejects.toThrow();
});
