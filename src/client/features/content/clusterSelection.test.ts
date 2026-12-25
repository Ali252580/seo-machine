import { it, expect } from "vitest";
import {
  combinePages,
  combineTopics,
  draftGroup,
  saveSelection,
  emptyInfo,
} from "./clusterSelection";
import { identity } from "@/shared/clusterBlueprint";
const pillar = { url: "https://site.ir/roof", title: "باغ بام" };
const member = { url: "https://site.ir/cost", title: "قیمت" };
const other = { url: "https://site.ir/design", title: "طراحی" };
it("keeps the edited title, omits the pillar and removed pages and combines distinct sources", () => {
  const edited = { ...member, title: "هزینهٔ اجرا" };
  expect(
    combinePages(pillar, [edited], [pillar, member, other, other]),
  ).toEqual([edited, other]);
  expect(
    combinePages(pillar, [edited], [member, other], [identity(other)]),
  ).toEqual([edited]);
});
it("does not restore removed ideas on a new run or mutate saved data during a transfer", () => {
  const ideas = combineTopics(
    ["گیاهان"],
    ["گیاهان", "عایق", "آبیاری"],
    ["عایق"],
  );
  expect(ideas).toEqual(["گیاهان", "آبیاری"]);
  const saved = [{ pillar: other, pages: [pillar, member] }];
  const group = draftGroup(pillar, [member], {
    ...emptyInfo,
    ideas,
    topic: "روف گاردن",
  })!;
  expect(group.pillar.pillarTopics).toEqual(["روف گاردن"]);
  expect(group.planned).toEqual(ideas);
  expect(saveSelection(saved, group, null)).toEqual([
    { pillar: other, pages: [member] },
    group,
  ]);
  expect(saved[0].pages).toHaveLength(2);
  expect(saveSelection(saved, group, other.url)).toEqual([group]);
});
