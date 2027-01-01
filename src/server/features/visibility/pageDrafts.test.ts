import { it, expect, vi } from "vitest";
import { fixtureDb } from "./fixture-db";
import { profile, owner } from "./fixture";
import { observe } from "./observe";
import { pageDrafts } from "./pageDrafts";
import { graphCode, graphFor } from "@/shared/visibility/graph";
import { evidence } from "@/shared/visibility/identity";
import { save } from "./store";
import { resolve } from "./scope";
import { preview } from "./audits";
const home = "https://example.com/";
function read(url: string, html: string) {
  return {
    url,
    source: "crawl" as const,
    proof: evidence(url, observe(html, url, profile, "1")),
  };
}
function block(graph: unknown, plugin = "yoast-schema-graph") {
  return (
    '<script type="application/ld+json" class="' +
    plugin +
    '">' +
    JSON.stringify({ "@graph": graph }) +
    "</script>"
  );
}
it("retains the site's literal publisher ID, recognises name visibility, and reuses the same graph on each page", () => {
  const id = "https://example.com#Organization";
  const site = read(
    home,
    block(
      [{ "@type": "Organization", "@id": id, name: profile.name, url: home }],
      "saswp-schema-markup-output",
    ),
  );
  const drafts = pageDrafts("example.com", profile, [
    site,
    read(home + "about", ""),
    read(home + "blog/", ""),
    read(home + "contact", ""),
  ])!;
  expect(site.proof.schema?.issue).toBe("visibility");
  expect(drafts.pages[0].generator).toBe("saswp");
  expect(drafts.pages.map((p) => p.type)).toEqual([
    "WebPage",
    "AboutPage",
    "CollectionPage",
    "ContactPage",
  ]);
  for (const item of drafts.pages) {
    const code = graphCode(drafts, item);
    expect(JSON.parse(code)).toMatchObject({
      "@context": "https://schema.org",
      "@graph": [
        { "@id": id, name: profile.name },
        { "@type": "WebSite", publisher: { "@id": id } },
        { url: item.url, publisher: { "@id": id } },
      ],
    });
  }
});
it("reuses existing Yoast nodes, distinguishes AboutPage from Article and ignores untrusted fields", () => {
  const url = home + "about";
  const sample = read(
    url,
    block([
      { "@type": "WebSite", "@id": home + "#site" },
      { "@type": "WebPage", "@id": url },
      { "@type": "Article", author: "private", headline: "not a brand" },
    ]),
  );
  const data = pageDrafts("example.com", profile, [sample])!;
  expect(data.pages[0]).toMatchObject({
    type: "AboutPage",
    pageId: url,
    generator: "yoast",
    articleOnAbout: true,
  });
  expect(data.site["@id"]).toBe(home + "#site");
  expect(graphFor(data, data.pages[0])["@graph"][2]).toMatchObject({
    mainEntity: { "@id": home + "#organization" },
  });
  expect(graphCode(data, data.pages[0])).not.toMatch(
    /private|Article|not a brand/,
  );
});
it("isolates tenants, refuses private, noncanonical and excluded URLs, and escapes script boundaries", () => {
  const data = pageDrafts(
    "example.com",
    {
      ...profile,
      description: "</script> &",
      social: ["https://other.ir/?token=secret"],
    },
    [
      read(
        home,
        block([{ "@type": "Organization", "@id": "https://foreign.ir/#x" }]),
      ),
      read("https://other.ir/", ""),
      read(home + "admin", ""),
      read(home + "fusion_tb_section/header/", ""),
      read(home + "old", '<link rel="canonical" href="/">'),
      read(home + "draft", '<meta name="robots" content="noindex">'),
      read(home + "test?token=secret", ""),
    ],
  )!;
  expect(data.pages).toHaveLength(1);
  expect(data.pages[0].review).toBe(true);
  const raw = graphCode(data, data.pages[0]);
  expect(raw).not.toMatch(/<|secret|foreign/);
  expect(JSON.parse(raw)).toEqual(graphFor(data, data.pages[0]));
});
it("keeps one stable ID across pages with incompatible existing IDs and warns before merging", () => {
  const source = (url: string, id: string) =>
    read(
      url,
      block([
        {
          "@type": "WebSite",
          publisher: {
            "@type": "Organization",
            "@id": home + id,
            name: profile.name,
          },
        },
      ]),
    );
  const data = pageDrafts("example.com", profile, [
    source(profile.about, "#second"),
    source(home, "#first"),
  ])!;
  expect(data.org["@id"]).toBe(home + "#first");
  expect(data.pages.every((x) => x.review)).toBe(true);
});
it("automatically prepares private drafts for a newly approved project without a network call or writes", async () => {
  const db = fixtureDb();
  const c = await resolve(owner, true);
  const network = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(Error("offline"));
  expect((await preview(c)).drafts).toBeNull();
  const version = await save(c, profile, 0);
  const before = db.prepare("SELECT count(*) n FROM visibility_records").get();
  const initial = await preview(c);
  expect(initial.drafts?.pages.map((p) => p.url)).toEqual([
    home,
    profile.about,
    profile.contact,
    home + "roof",
  ]);
  expect((await preview({ ...c, manage: false })).drafts).toBeNull();
  expect((await preview({ ...c, organizationId: "b" })).drafts).toBeNull();
  const config = JSON.stringify({
    crawl: {
      robots: "User-agent: *",
      robotsStatus: 200,
      visibility: {
        [home]: observe(
          block([{ "@type": "Organization", "@id": "#company" }]),
          home,
          profile,
          version.id,
        ),
      },
    },
  });
  db.prepare(
    "INSERT INTO audits(id,project_id,started_by_user_id,start_url,status,config,completed_at) VALUES('one','p','u',?,'completed',?,'2026-12-12')",
  ).run(home, config);
  for (let i = 0; i <= 60; i++)
    db.prepare(
      "INSERT INTO audit_pages(id,audit_id,url,status_code,word_count,fetch_class) VALUES(?,'one',?,?,25,'ok')",
    ).run(
      "page" + i,
      i === 0 ? home : home + "service-" + i,
      i === 10 ? 404 : 200,
    );
  const refreshed = await preview(c);
  expect(refreshed.drafts?.pages.length).toBeGreaterThan(50);
  expect(refreshed.drafts?.org["@id"]).toBe(home + "#company");
  expect(
    refreshed.drafts?.pages.some((p) => p.url === home + "service-10"),
  ).toBe(false);
  expect(db.prepare("SELECT count(*) n FROM visibility_records").get()).toEqual(
    before,
  );
  expect(network).not.toHaveBeenCalled();
});
