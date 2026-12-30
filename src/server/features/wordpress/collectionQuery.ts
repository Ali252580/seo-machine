import { AppError } from "@/server/lib/errors";

export type Collection = "pages" | "posts";

export function collectionQuery(
  collection: Collection,
  capabilities: Record<string, boolean>,
  filters: { slug: string } | { search: string },
) {
  const edit = capabilities[`edit_${collection}`] === true;
  return new URLSearchParams({
    ...filters,
    context: edit ? "edit" : "view",
    status: edit ? "any" : "publish",
    per_page: "50",
    _fields: "id,link,slug,title,status,categories",
  });
}

export function requireWordPressAccess(
  caps?: Record<string, boolean>,
  target?: Collection,
) {
  if (
    !caps ||
    !(target ? caps[`edit_${target}`] : caps.edit_posts || caps.edit_pages)
  ) {
    throw new AppError("VALIDATION_ERROR", "Insufficient WordPress access.");
  }
  return caps;
}
