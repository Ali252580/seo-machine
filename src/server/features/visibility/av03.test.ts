import { it, expect } from "vitest";
import { sample, policy, previewHome } from "./sample";
import { profile } from "./fixture";
it("AV-03 keeps agents, origin, line numbers and transport errors separate", () => {
  const origin = "https://example.com",
    url = origin + "/roof";
  const r = {
    origin,
    status: 200,
    body: "User-agent: OAI-SearchBot\nDisallow: /roof\nUser-agent: Googlebot\nAllow: /",
  };
  const access = policy(r);
  expect(access(url, "OAI-SearchBot")).toEqual({ allowed: false, line: 2 });
  expect(access(url, "Googlebot").allowed).toBe(true);
  expect(access(url, "OpenSEO-Audit").allowed).toBe(true);
  expect(access("http://example.com/roof", "Googlebot").allowed).toBeNull();
  for (const status of [null, 503])
    expect(policy({ ...r, status })(url, "Googlebot").allowed).toBeNull();
  expect(policy({ ...r, status: 404 })(url, "Googlebot").allowed).toBe(true);
  const fa = origin + "/%d8%aa";
  expect(
    sample(origin, { ...profile, about: fa }, [origin + "/%D8%AA"]),
  ).not.toContain(origin + "/%D8%AA");
  const links = [
    "/private",
    "/a?token=123",
    "/roof",
    "/roof",
    "/a/1",
    "/b/2",
    "/a/2",
  ].map((path) => origin + path);
  expect(sample(origin, profile, links, 6)).toEqual([
    origin + "/",
    profile.about,
    profile.contact,
    url,
    origin + "/a/1",
    origin + "/b/2",
  ]);
});

it("AV-03 only previews an isolated group and exact home", () => {
  const origin = "https://example.com",
    urls = [origin + "/", origin + "/private"],
    agent = "OAI-SearchBot";
  const rules = {
    origin,
    status: 200,
    body: "User-agent: OAI-SearchBot\nDisallow: /",
  };
  expect(previewHome(rules, agent, urls)).toEqual({ agent, line: 1 });
  expect(
    previewHome(
      { ...rules, body: "User-agent: GPTBot\n" + rules.body },
      agent,
      urls,
    ),
  ).toBeNull();
  expect(
    previewHome({ ...rules, body: "User-agent: *\nDisallow: /" }, agent, urls),
  ).toBeNull();
});
