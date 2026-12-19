import { it, expect } from "vitest";
import { clusterBody } from "./clusterBody";
import { rankPillars } from "@/shared/keywordPillar";
import {
  queueInventory,
  relevantSupport,
  verifiedInventory,
} from "@/shared/clusterEvidence";

const domain = "example.org";
const title = "تراس سبز";
const url = "https://example.org/terrace/";
const content =
  "<p>" +
  "برای طراحی تراس سبز ابتدا به نور و آبیاری مناسب توجه کنید ".repeat(6) +
  "</p>";
const hub = { url, title, ...clusterBody("<main>" + content + "</main>") };
it("never recommends a gallery using title, image captions, navigation or clicks", () => {
  const gallery = {
    title,
    url: url + "2",
    ...clusterBody(
      "<main><h1>تراس سبز</h1><nav>" +
        content +
        '</nav><figure><img alt="تراس سبز"><figcaption>' +
        content +
        "</figcaption></figure></main>",
    ),
  };
  expect(gallery.bodyKind).toBe("visual");
  expect(hub.bodyKind).toBe("text");
  const alias = { ...hub, url: url + "3", canonicalUrl: url };
  const ads = {
    title,
    url: url + "4",
    ...clusterBody(content.replaceAll(title, "دوچرخه کوهستان")),
  };
  expect(verifiedInventory([hub, alias, gallery])).toEqual([hub]);
  expect(
    queueInventory([hub, gallery, alias, { title, url: url + "5" }]),
  ).toEqual([hub]);
  expect(relevantSupport(hub, ads)).toBe(false);
  const choices = rankPillars(
    title,
    domain,
    [hub, gallery, ads, alias],
    [{ url: gallery.url, clicks: 20, impressions: 100, position: 1 }],
    { verified: true },
  );
  expect(choices.map((c) => c.page.url)).toEqual([url]);
  expect(choices[0].aliases).toEqual([alias.url]);
});
it("rejects a matching path with unrelated body text and no search data", () => {
  const unrelated = {
    title,
    url: "https://example.org/تراس-سبز/",
    ...clusterBody(content.replaceAll(title, "کتاب جدید")),
  };
  expect(
    rankPillars(title, domain, [unrelated], [], { verified: true }),
  ).toEqual([]);
  expect(
    rankPillars(
      title,
      domain,
      [unrelated],
      [{ url: unrelated.url, clicks: 2, impressions: 8, position: 4 }],
      { verified: true },
    )[0].metric?.clicks,
  ).toBe(2);
});
