import { expect, it } from "vitest";
import { clusterLinkEvidence } from "./clusterLinkEvidence";

const cluster = {
  pillar: { url: "https://example.com/roof/", title: "روف گاردن" },
  pages: [{ url: "https://example.com/design/", title: "طراحی روف گاردن" }],
};
const source = cluster.pages[0].url;

it("does not count template links and uses a natural phrase before the site name", () => {
  const example = {
    ...cluster,
    pillar: { ...cluster.pillar, title: "راهنمای روف گاردن | چکادبام" },
  };
  const html =
    '<main><div class="breadcrumb"><a href="/roof">Home</a></div><div class="entry-content"><p>برای اجرای روف گاردن به زهکشی توجه کنید.</p><div class="related-posts"><a href="/roof">More</a></div></div></main>';
  expect(clusterLinkEvidence(html, example, source)?.[0]).toMatchObject({
    status: "missing",
    context: "برای اجرای روف گاردن به زهکشی توجه کنید.",
  });
});
it.each([
  ['<a href="/roof">اینجا کلیک کنید</a>', "weak"],
  ['<a href="/roof" rel="noopener nofollow">بام سبز</a>', "restricted"],
  [
    '<a href="https://www.example.com/roof?utm_source=abc"><img alt="بام سبز"/></a>',
    "linked",
  ],
])("audits the anchor and rel attribute of %s", (markup, status) => {
  expect(
    clusterLinkEvidence("<main>" + markup + "</main>", cluster, source)?.[0]
      .status,
  ).toBe(status);
});
it("does not suggest a link to another spelling of the source URL", () => {
  const pillar = { title: "تراس", url: "https://example.com/%d8%aa/" };
  const alias = { title: "نمونه تراس", url: "https://example.com/%D8%AA" };
  const evidence = clusterLinkEvidence(
    "<main><p>نمونه تراس</p></main>",
    { pillar, pages: [alias] },
    pillar.url,
  );
  expect(evidence).toEqual([]);
});

it("reads the main section in a legacy theme without scanning its footer", () => {
  const html =
    '<section class="container-fluid main-body"><p><a href="/roof/">روف گاردن</a></p></section><footer><article>ناوبری</article></footer>';
  expect(clusterLinkEvidence(html, cluster, source)?.[0].status).toBe("linked");
});

it("keeps existing links and identifies conflicting anchors in the main content", () => {
  expect(
    clusterLinkEvidence(
      '<main><p><a href="/roof#tips">بام سبز</a></p></main>',
      cluster,
      source,
    ),
  ).toEqual([
    { url: cluster.pillar.url, status: "linked", context: "بام سبز" },
  ]);
  expect(
    clusterLinkEvidence(
      '<article><a href="/other">روف‌گاردن</a></article>',
      cluster,
      source,
    ),
  ).toEqual([
    { url: cluster.pillar.url, status: "review", context: "روف‌گاردن" },
  ]);
});

it("uses visible whole phrases and ignores menus, code, and existing anchors", () => {
  const html =
    '<main><nav><a href="/roof">روف گاردن</a></nav><p><code>روف گاردن</code></p><p>برای روف‌گاردن از گیاهان مقاوم استفاده کنید.</p></main>';
  expect(clusterLinkEvidence(html, cluster, source)).toEqual([
    {
      url: cluster.pillar.url,
      status: "missing",
      context: "برای روف‌گاردن از گیاهان مقاوم استفاده کنید.",
    },
  ]);
  expect(
    clusterLinkEvidence(
      '<main><p><a href="/other">نمونهٔ روف گاردن چکادبام</a></p><p>روف گاردنکار</p></main>',
      cluster,
      source,
    )?.[0].context,
  ).toBe("");
  expect(
    clusterLinkEvidence("<nav>روف گاردن</nav>", cluster, source),
  ).toBeNull();
});
