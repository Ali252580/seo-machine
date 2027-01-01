import { expect, it } from "vitest";
import { outlineRequest } from "./outlineRequest";

const source = {
  host: "example.org",
  title: "منبع",
  excerpt: "متن",
  commercial: false,
};
const request = {
  projectId: "project",
  keyword: "بام سبز",
  title: "انتخاب بام سبز",
  format: "مقایسه",
  brief: "",
  evidence: "",
  sources: [source, { ...source, host: "example.com" }],
  brand: [
    "کسب‌وکار، مخاطب و بازار · پیشنهادی · " + "ب".repeat(1000),
    "لحن برند",
  ],
};
it("accepts attributed project notes from both editors without changing the stored text", () => {
  const out = outlineRequest.parse(request);
  expect(out.brand).toEqual([request.brand[0].slice(0, 400), "لحن برند"]);
  expect(request.brand[0].length).toBeGreaterThan(1000);
  expect(outlineRequest.parse(out)).toEqual(out);
});
it("still bounds input and requires at least two sources", () => {
  for (const overrides of [
    { brand: ["a".repeat(1101)] },
    { brand: Array(5).fill("x") },
    { sources: [source] },
  ]) {
    expect(outlineRequest.safeParse({ ...request, ...overrides }).success).toBe(
      false,
    );
  }
});
