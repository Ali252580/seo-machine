import { expect, it } from "vitest";
import { projectProblem } from "./projectFields";
import { matchesProject, projectQuery, projectLabel } from "./projectLabels";
it("validates an optional project URL like the server", () => {
  expect(projectProblem("   ", "")?.field).toBe("name");
  expect(projectProblem("example", "bad url")?.field).toBe("domain");
  expect(projectProblem("example", "https://www.example.com/guide")).toBeNull();
  expect(projectProblem("example", "")).toBeNull();
});
it("matches Persian spelling and pasted links in both project pickers", () => {
  const p = { name: "کالای من", domain: "shop.example.com" };
  for (const value of [
    "كالاي من",
    "کالای‌من",
    "shop",
    "https://www.shop.example.com/page?q=y",
    "www.shop.example.com/",
  ])
    expect(matchesProject(p, projectQuery(value))).toBe(true);
  expect(matchesProject(p, projectQuery("https://other.example.com"))).toBe(
    false,
  );
  expect(projectLabel(p)).toBe(p.name);
});
it("keeps the original name searchable for generated projects", () => {
  for (const text of ["پیش فرض", "Default", "پیش‌فرض"])
    expect(matchesProject({ name: "Default" }, text)).toBe(true);
});
it("matches complete Persian spellings of Latin project names and domains", () => {
  const projects = [
    { name: "aramax24" },
    { name: "Website", domain: "chekadbam.com" },
    { name: "test", domain: "golestan.ir" },
  ];
  for (const [i, spellings] of [
    ["آرامکس", "ارامكس۲۴", "آرامکس 24"],
    ["چکادبام", "چكاد بام"],
    ["گلستان"],
  ].entries()) {
    for (const q of spellings)
      expect(projects.filter((p) => matchesProject(p, q))).toEqual([
        projects[i],
      ]);
  }
  for (const q of [
    "چکاد",
    "آرامکس۲۳",
    "رام",
    "مثال",
    "آرامکس.ir",
    "چکادبام foo",
  ])
    expect(projects.some((p) => matchesProject(p, q))).toBe(false);
});
