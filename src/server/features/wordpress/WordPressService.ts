import {
  collectionQuery,
  requireWordPressAccess,
  type Collection,
} from "./collectionQuery";
import { attachDraftPhotos, type DraftPhotos } from "./draftPhotos";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { projects, wordpressConnections } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import { normalizeAndValidateStartUrl } from "@/server/lib/audit/url-policy";
import { AppError } from "@/server/lib/errors";
import {
  validateArticleDraftStructure,
  validateArticleHtml,
} from "./articleHtml";

type Page = {
  id: number;
  link: string;
  slug: string;
  title: { rendered: string };
  status: string;
  kind?: "page" | "post";
  categories?: number[];
};
type Credentials = { siteUrl: string; username: string; password: string };

function authHeader(credentials: Credentials) {
  return `Basic ${btoa(
    String.fromCharCode(
      ...new TextEncoder().encode(
        `${credentials.username}:${credentials.password}`,
      ),
    ),
  )}`;
}

function comparableTitle(value: string) {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u064B-\u065F\u0670\u200C\u200D]/g, "")
    .replace(/[ي]/g, "ی")
    .replace(/[ك]/g, "ک")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLocaleLowerCase();
}

function siteHost(domain: string) {
  return new URL(domain.includes("://") ? domain : `https://${domain}`).hostname
    .replace(/^www\./, "")
    .toLowerCase();
}

async function request<T>(
  credentials: Credentials,
  path: string,
  init?: RequestInit,
): Promise<T> {
  await normalizeAndValidateStartUrl(credentials.siteUrl);
  const url = new URL(`/wp-json/wp/v2/${path}`, credentials.siteUrl);
  const response = await fetch(url, {
    ...init,
    redirect: "manual", // Credentials must never follow a cross-origin redirect.
    signal: AbortSignal.timeout(init ? 10_000 : 25_000),
    headers: {
      Authorization: authHeader(credentials),
      "Content-Type": "application/json",
    },
  });
  if (!response.ok)
    throw new AppError(
      "VALIDATION_ERROR",
      `WordPress API returned ${response.status}`,
    );
  return response.json();
}

/** Upload one reviewed generated image to this project's WordPress media library. */
export async function uploadWordPressArticleImage(
  projectId: string,
  bytes: Uint8Array,
  mediaType: "image/jpeg" | "image/png" | "image/webp",
  altText: string,
) {
  const credentials = await client(projectId);
  await normalizeAndValidateStartUrl(credentials.siteUrl);
  const extension =
    mediaType === "image/jpeg" ? "jpg" : mediaType.split("/")[1];
  const response = await fetch(
    new URL("/wp-json/wp/v2/media", credentials.siteUrl),
    {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(30_000),
      headers: {
        Authorization: authHeader(credentials),
        "Content-Type": mediaType,
        "Content-Disposition": `attachment; filename="openseo-${crypto.randomUUID()}.${extension}"`,
      },
      body: new Blob([Uint8Array.from(bytes)], { type: mediaType }),
    },
  );
  if (!response.ok)
    throw new AppError(
      "VALIDATION_ERROR",
      `WordPress media API returned ${response.status}`,
    );
  const media = z
    .object({ id: z.number().int(), source_url: z.string().url() })
    .parse(await response.json());
  await request(credentials, `media/${media.id}`, {
    method: "POST",
    body: JSON.stringify({ alt_text: altText.slice(0, 250) }),
  });
  return { id: media.id, url: media.source_url };
}

export async function connectWordPress(input: {
  projectId: string;
  organizationId: string;
  userId: string;
  projectDomain: string;
  siteUrl: string;
  username: string;
  password: string;
}) {
  const siteUrl = await normalizeAndValidateStartUrl(input.siteUrl);
  const parsed = new URL(siteUrl);
  if (
    parsed.protocol !== "https:" ||
    siteHost(siteUrl) !== siteHost(input.projectDomain) ||
    parsed.pathname !== "/" ||
    parsed.search
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "WordPress URL must be the HTTPS root of the project domain.",
    );
  }
  const credentials = {
    siteUrl: parsed.origin,
    username: input.username,
    password: input.password,
  };
  const user = await request<{ capabilities?: Record<string, boolean> }>(
    credentials,
    "users/me?context=edit",
  );
  if (!user.capabilities?.edit_pages && !user.capabilities?.edit_posts) {
    throw new AppError(
      "VALIDATION_ERROR",
      "This WordPress account cannot create pages or posts.",
    );
  }
  const secret = (await getAuth().$context).secretConfig;
  const encryptedPassword = await symmetricEncrypt({
    key: secret,
    data: input.password,
  });
  await db
    .insert(wordpressConnections)
    .values({
      projectId: input.projectId,
      organizationId: input.organizationId,
      siteUrl: credentials.siteUrl,
      username: input.username,
      encryptedPassword,
      connectedByUserId: input.userId,
    })
    .onConflictDoUpdate({
      target: wordpressConnections.projectId,
      set: {
        siteUrl: credentials.siteUrl,
        username: input.username,
        encryptedPassword,
        connectedByUserId: input.userId,
        updatedAt: new Date().toISOString(),
      },
    });
}

export async function getWordPressConnection(projectId: string) {
  const [row] = await db
    .select()
    .from(wordpressConnections)
    .where(eq(wordpressConnections.projectId, projectId))
    .limit(1);
  return row ? { siteUrl: row.siteUrl, username: row.username } : null;
}

export async function disconnectWordPress(projectId: string) {
  await db
    .delete(wordpressConnections)
    .where(eq(wordpressConnections.projectId, projectId));
}

async function client(projectId: string): Promise<Credentials> {
  const [row] = await db
    .select()
    .from(wordpressConnections)
    .where(eq(wordpressConnections.projectId, projectId))
    .limit(1);
  if (!row)
    throw new AppError(
      "VALIDATION_ERROR",
      "WordPress is not connected for this project.",
    );
  const [project] = await db
    .select({ domain: projects.domain })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  if (!project?.domain || siteHost(project.domain) !== siteHost(row.siteUrl)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "WordPress connection no longer matches the project domain.",
    );
  }
  return {
    siteUrl: row.siteUrl,
    username: row.username,
    password: await symmetricDecrypt({
      key: (await getAuth().$context).secretConfig,
      data: row.encryptedPassword,
    }),
  };
}

async function collectionReader(credentials: Credentials, target?: Collection) {
  const user = await request<{ capabilities?: Record<string, boolean> }>(
    credentials,
    "users/me?context=edit&_fields=capabilities",
  );
  const caps = requireWordPressAccess(user.capabilities, target);
  // Contributors can inspect their drafts but only published service pages.
  return (filters: { slug: string } | { search: string }) =>
    Promise.all(
      (["pages", "posts"] as const).map((collection) =>
        request<Page[]>(
          credentials,
          `${collection}?${collectionQuery(collection, caps, filters)}`,
        ),
      ),
    );
}

export async function listWordPressPages(projectId: string, search: string) {
  const read = await collectionReader(await client(projectId));
  const [pages, posts] = await read({ search });
  return [
    ...pages.map((page) => ({ ...page, kind: "page" as const })),
    ...posts.map((post) => ({ ...post, kind: "post" as const })),
  ];
}

export async function listWordPressCategories(projectId: string) {
  return request<unknown>(
    await client(projectId),
    "categories?per_page=100&_fields=id,name,link,parent",
  );
}

export async function createWordPressDraft(
  projectId: string,
  title: string,
  content: string,
  slug: string,
  options:
    | "page"
    | "post"
    | { kind: "page" | "post"; photos: DraftPhotos } = "page",
) {
  const { kind, photos } =
    typeof options === "string" ? { kind: options, photos: [] } : options;
  validateArticleHtml(content);
  validateArticleDraftStructure(content);
  const credentials = await client(projectId);
  const endpoint = kind === "post" ? "posts" : "pages";
  // Check both kinds before creating a new target. A post with the same topic
  // as a page is still a duplicate, even if WordPress allows both URLs.
  const read = await collectionReader(credentials, endpoint);
  const existing = (await read({ slug })).flat();
  if (existing.length) return { existing: true, page: existing[0] };
  const byTitle = (await read({ search: title })).flat();
  const duplicate = byTitle.find(
    (page) => comparableTitle(page.title.rendered) === comparableTitle(title),
  );
  if (duplicate) return { existing: true, page: duplicate };
  const article = await attachDraftPhotos(content, photos, (path) =>
    request(credentials, path),
  );
  const page = await request<Page>(credentials, endpoint, {
    method: "POST",
    body: JSON.stringify({ title, ...article, slug, status: "draft" }),
  });
  return { existing: false, page: { ...page, kind } };
}

export async function draftTransport(
  projectId: string,
  kind: "post" | "page",
  id: number,
) {
  const credentials = await client(projectId);
  const path = (kind === "post" ? "posts/" : "pages/") + id + "?context=edit";
  const fetchDraft = async (init?: RequestInit) => {
    const data = await request<{
      id: number;
      status: string;
      title: { raw: string };
      content: { raw: string };
      modified_gmt: string;
    }>(credentials, path, init);
    if (data.id !== id || data.status !== "draft")
      throw new AppError("CONFLICT");
    return {
      id,
      status: "draft" as const,
      site: credentials.siteUrl,
      title: data.title.raw,
      content: data.content.raw,
      modified: data.modified_gmt,
    };
  };
  return {
    read: () => fetchDraft(),
    write: (next: { title: string; content: string; status: "draft" }) =>
      fetchDraft({
        method: "POST",
        body: JSON.stringify({ ...next, status: "draft" }),
      }),
  };
}
