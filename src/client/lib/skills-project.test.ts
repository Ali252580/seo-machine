import { expect, it } from "vitest";
import { selectedSkillsProject } from "./skills-project";
it("keeps scoped navigation independent of project order and other tabs", () => {
  const projects = [{ id: "b" }, { id: "a" }];
  for (const id of ["a", "b", "a"])
    expect(selectedSkillsProject("?projectId=" + id, projects)).toBe(id);
  for (const query of [
    "",
    "?projectId=",
    "?projectId=z",
    "?projectId=a&projectId=b",
  ])
    expect(selectedSkillsProject(query, projects)).toBeNull();
  expect(selectedSkillsProject("?projectId=a", undefined)).toBeNull();
  expect(selectedSkillsProject("?projectId=a", [{ id: "b" }])).toBeNull();
});
