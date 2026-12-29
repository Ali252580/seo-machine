import type { Profile } from "@/shared/visibility/profile";
export const profile: Profile = {
  name: "چکاد بام",
  latin: "Chekad",
  aliases: ["چکادبام"],
  locale: "fa-IR",
  market: "ایران",
  activity: "ساختمان",
  description: "طراحی بام سبز",
  about: "https://example.com/about",
  contact: "https://example.com/contact",
  services: ["بام سبز"],
  regions: ["تهران"],
  social: [],
  competitors: [{ domain: "other.ir", name: "رقیب" }],
  pages: [
    {
      url: "https://example.com/roof",
      topic: "بام سبز",
      question: "بام سبز چیست؟",
    },
  ],
  confirmed: true,
};
export const owner = {
  role: "owner",
  userId: "u",
  projectId: "p",
  organizationId: "a",
};
