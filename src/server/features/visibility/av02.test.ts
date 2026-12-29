import { it, expect } from "vitest";
import { fixtureDb } from "./fixture-db";
import { prefill } from "./prefill";
import { resolve, verified } from "./scope";
import { save, current } from "./store";
import { profile, owner } from "./fixture";
it("AV-02 preserves approved names and refuses stale versions or wrong tenants", async () => {
  expect(fixtureDb()).toBeDefined();
  const c = await resolve(owner, true);
  await save(c, profile, 0);
  expect((await current(c))?.profile).toEqual(profile);
  await expect(save(c, profile, 0)).rejects.toThrow("CONFLICT");
  await expect(resolve({ ...owner, organizationId: "b" })).rejects.toThrow(
    "NOT_FOUND",
  );
  expect(verified("example.com.evil.ir", "sc-domain:example.com")).toBeNull();
  await expect(
    save(c, { ...profile, about: "https://other.ir" }, 1),
  ).rejects.toThrow();
});

it("prefills only public project evidence without publishing or crossing tenants", async () => {
  const db = fixtureDb(),
    c = await resolve(owner, true);
  db.exec(`INSERT INTO audits(id,project_id,started_by_user_id,start_url,status,completed_at) VALUES ('site','p','u','https://example.com/','completed','2026-10-10');
INSERT INTO audit_pages(id,audit_id,url,title,status_code,meta_description) VALUES ('home','site','https://example.com/','چکادبام | طراحی بام سبز',200,'طراحی فضای سبز'),('about','site','https://example.com/درباره-ما/','درباره ما | چکادبام',200,null),('contact','site','https://other.ir/contact/','تماس',200,null),('hidden','site','https://example.com/contact/?token=xxx','secret',200,null);
INSERT INTO project_key_pages(id,project_id,url,role,topic,updated_by) VALUES ('m','p','https://example.com/private','money','private','user'),('key','p','https://example.com/roof','money','بام سبز','user'); INSERT INTO project_context_sections(project_id,key,content,updated_by) VALUES ('p','business_overview','چکادبام (inferred) خدمات بام سبز، مطلب خصوصی ارائه می‌کند.','sam');`);
  expect(await prefill(c)).toMatchObject({
    name: "چکادبام",
    description: "طراحی فضای سبز",
    activity: "طراحی بام سبز",
    about: "https://example.com/درباره-ما/",
    contact: "",
    pages: [
      { url: "https://example.com/roof", topic: "بام سبز", question: "" },
    ],
    services: ["بام سبز"],
  });
  expect(await prefill({ ...c, blocked: ["context"] })).toMatchObject({
    services: [],
    pages: [],
  });
  expect(await prefill({ ...c, manage: false })).toBeNull();
  expect(await prefill({ ...c, organizationId: "b" })).toBeNull();
});
