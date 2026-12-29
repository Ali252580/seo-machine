import { expect, it } from "vitest";
import {
  keepPreviousProjectData,
  selectLandingProjectId,
} from "./project-query";

it("never displays one project's cached data while another project loads", () => {
  const oldReport = { siteUrl: "https://first.example/", clicks: 12 };
  expect(
    keepPreviousProjectData("second", oldReport, {
      queryKey: ["searchPerformance", "first"],
    }),
  ).toBeUndefined();
  expect(
    keepPreviousProjectData("first", oldReport, {
      queryKey: ["searchPerformance", "first", "last_28_days"],
    }),
  ).toBe(oldReport);
});

it("reopens the account's saved project with any browser storage", () => {
  const projects = [{ id: "default" }, { id: "connected" }];

  expect(selectLandingProjectId(projects, "connected", null)).toBe("connected");
  expect(selectLandingProjectId(projects, "connected", "default")).toBe(
    "connected",
  );
});

it("only reopens projects available in the active workspace", () => {
  const projects = [{ id: "default" }, { id: "other-project" }];

  expect(selectLandingProjectId(projects, "archived", "other-project")).toBe(
    "other-project",
  );
  expect(
    selectLandingProjectId(projects, "another-workspace", "archived"),
  ).toBe("default");
});
