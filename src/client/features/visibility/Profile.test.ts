import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { profile } from "@/server/features/visibility/fixture";
import { ProfileForm } from "./Profile";

vi.mock("@/serverFunctions/visibility", () => ({
  saveVisibility: vi.fn(),
  visibilityProposal: vi.fn(),
}));

function header(manage: boolean, saved: boolean) {
  const client = new QueryClient();
  const version = saved ? 1 : 0;
  if (manage)
    client.setQueryData(["brand-proposal", "u", "p", "example.com", version], {
      host: "example.com",
      version,
      profile: { ...profile, services: Array(20).fill("نمونه خدمت") },
    });
  const button = createElement(ProfileForm, {
    projectId: "p",
    account: "u",
    approved: false,
    onSaved: vi.fn(),
    data: {
      manage,
      host: "example.com",
      suggestions: [],
      current: saved
        ? { id: "saved", profile, version, at: "2026-12-30" }
        : null,
    },
  });
  const html = renderToStaticMarkup(
    createElement(QueryClientProvider, { client }, button),
  );
  client.clear();
  return html;
}

it.each([true, false])(
  "keeps a completed suggestion out of the report until the dialog opens (saved %s)",
  (saved) => {
    const html = header(true, saved);
    expect(html).toContain("بررسی پیشنهاد برند");
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).not.toContain("نمونه خدمت");
    expect(html).not.toContain("تأیید نهایی و ذخیره");
    expect(html).not.toMatch(/<dialog[^>]*\bopen\b/);
  },
);
it("only offers the saved brand to read-only viewers", () => {
  expect(header(false, true)).toContain("اطلاعات برند");
  expect(header(false, false)).toBe("");
});
