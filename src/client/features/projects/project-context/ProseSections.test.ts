import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { groundProfile } from "@/shared/siteProfile";
import { ProseSections } from "./ProseSections";
vi.mock("./shared", () => ({ useContextUpdate: () => ({ isPending: false }) }));
it("opens with pending sections, keeps the previous answer and inline choices, and accepts an unchanged suggestion", () => {
  const sections = [
    {
      key: "business_overview" as const,
      content: "شرکت طراحی و اجرا",
      updatedAt: "1",
      updatedBy: "user" as const,
    },
    {
      key: "positioning" as const,
      content: "بازدید اولیه رایگان است",
      updatedAt: "1",
      updatedBy: "user" as const,
    },
  ];
  const quote = "بازدید فقط در تهران رایگان است";
  const source = { id: 0, quote };
  const profile = groundProfile(
    "example.ir",
    [{ url: "https://example.ir/about", title: "معرفی", text: quote }],
    sections,
    {
      pages: [{ ...source, primary: "معرفی", secondary: [], uncertain: false }],
      fields: [
        {
          key: "positioning",
          question: "محدودهٔ بازدید کجاست؟",
          summary: quote,
          conflict: true,
          choices: [quote],
          sources: [source],
        },
        {
          key: "current_goal",
          summary: "درخواست بازدید",
          question: "",
          choices: [],
          conflict: false,
          sources: [source],
        },
      ],
    },
  );
  const html = renderToStaticMarkup(
    h(ProseSections, { sections, profile, projectId: "one", onSaved: vi.fn() }),
  );
  expect(html.indexOf("اختلاف اطلاعات")).toBeLessThan(
    html.indexOf("شرکت طراحی و اجرا"),
  );
  for (const s of [
    "بازدید اولیه رایگان است",
    quote,
    "محدودهٔ بازدید کجاست؟",
    "حفظ پاسخ قبلی",
    "https://example.ir/about",
    ">تأیید<",
  ])
    expect(html).toContain(s);
});
