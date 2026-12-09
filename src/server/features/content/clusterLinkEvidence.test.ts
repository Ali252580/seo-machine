import { expect, it } from "vitest";
import { clusterLinkEvidence } from "./clusterLinkEvidence";

const cluster = {
  pillar: { url: "https://example.com/roof/", title: "روف گاردن" },
  pages: [{ url: "https://example.com/design/", title: "طراحی روف گاردن" }],
};
const source = cluster.pages[0].url;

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
