import { relation } from "./automationEvidence";
import type { MarketCheck, SkillRun } from "@/shared/automaticSkills";
import { sort } from "remeda";
import { inspect, type Page } from "./marketRead";
import { externalUrls, host } from "./marketTargets";
import { pageKey } from "./setupPages";

type Item = MarketCheck["items"][number];
const fa = (n: number) => n.toLocaleString("fa");
const text = (p: Page) =>
  (p.title + " " + p.excerpt)
    .replace(/[\s‌]+/gu, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک");
const membership =
  /شرایط عضویت|مدارک عضویت|عضویت در انجمن|حق عضویت|فهرست اعضا|membership (?:requirements|fees|criteria)|members only/i;
const licence =
  /پروان[هۀ][ٔ ]*(?:تأسیس|تاسیس|بهره|فعالیت|کسب)|گواهی فعالیت صنعتی|industrial licen[cs]e/i;
const fee =
  /حق عضویت|هزینه (?:ثبت|درج|عضویت|انتشار)|تعرفه (?:ثبت|درج|تبلیغ)|\b(?:membership|listing|publication) fees?\b/i;
const ads =
  /تبلیغات|رپورتاژ|ریپورتاژ|محتوای اسپانسری|advertise with us|sponsored (?:posts?|content)|media kit/i;
const editorial =
  /ارسال مقاله|راهنمای نویسندگان|ارتباط با تحریریه|write for us|submission guidelines/i;

async function prospect(p: Page, own?: string) {
  // One explicit policy link at most. Use the same validated, bounded reader as the original page.
  const rules = p.policy && p.policy !== p.url ? await inspect(p.policy) : null;
  const evidence = text(p) + (rules ? " " + text(rules) : "");
  const member = membership.test(evidence);
  const licensed = member && licence.test(evidence);
  const costs = fee.test(evidence);
  const advertising = ads.test(evidence);
  const submission = editorial.test(evidence);
  const condition = licensed
    ? "در شرایط عضویت به پروانه یا گواهی فعالیت اشاره شده است. پیش از پیشنهاد درج، صلاحیت کسب‌وکار را بررسی کنید."
    : member
      ? "مسیر عضویت دیده شد. عضویت و امکان ثبت در فهرست را جداگانه بررسی کنید."
      : submission
        ? "مسیر تحریریه یا ارسال مطلب دیده شد. شرایط پذیرش موضوع و ارجاع به منبع را بررسی کنید."
        : "پذیرش معرفی یا درج لینک در متن بررسی‌شده تأیید نشد.";
  const price = costs
    ? "به تعرفه یا هزینه اشاره شده است. مبلغ و ارتباط آن با این درخواست باید بررسی شود."
    : advertising
      ? "نشانهٔ تبلیغات دیده شد. احتمال هزینه وجود دارد و پذیرش رایگان تأیید نشده است."
      : "هزینه نامشخص است. رایگان بودن تأیید نشده است.";
  const state = member
    ? "مشروط به بررسی عضویت"
    : costs || advertising
      ? "بررسی هزینه"
      : submission
        ? "بررسی تحریریه"
        : "نیاز به شواهد بیشتر";
  const kind = own ? relation(p, own) : "unknown";
  const label = {
    existing_link: "پیوند به دامنه دیده شد. بررسی پیوند موجود",
    unlinked_mention: "نام برند در نمونه بدون پیوند مشاهده شد",
    potential_editorial: "گزینهٔ تحریریه",
    directory_candidate: "گزینهٔ فهرست",
    unknown: "ارتباط تأیید نشده",
  }[kind];
  const item: Item = {
    kind,
    asset: own,
    contact: p.contact,
    qualified:
      kind === "potential_editorial" && !!p.contact && !costs && !advertising,
    title: host(p.url).slice(0, 100) + " · " + state,
    detail: [
      ...(own
        ? [
            label +
              " · " +
              (p.contact
                ? "مسیر تماس عمومی دیده شد."
                : "مسیر تماس نامشخص است."),
          ]
        : []),
      condition,
      price,
      p.policy && !rules ? "صفحهٔ شرایط یا تبلیغات خوانده نشد." : "",
      rules && host(p.url) !== host(rules.url)
        ? "منبع دوم روی دامنهٔ دیگری است. وابستگی آن را بررسی کنید."
        : "",
    ]
      .filter(Boolean)
      .join(" "),
    sources: [
      p.url,
      ...(rules ? [rules.url] : []),
      ...(own && p.contact ? [p.contact] : []),
    ],
  };
  return {
    item,
    rank: member
      ? 3
      : submission && !costs && !advertising
        ? 0
        : costs || advertising
          ? 1
          : 2,
  };
}
export async function prospectChecks(
  pages: Page[],
  own?: string,
): Promise<MarketCheck> {
  const rows = await Promise.all(
    pages.slice(0, 5).map((p) => prospect(p, own)),
  );
  return {
    note: "این موارد برای بررسی اولیه‌اند. پذیرش لینک و مبلغ همکاری تأیید نشده‌اند.",
    urls: pages.slice(0, 5).map((p) => p.url),
    items: sort(rows, (a, b) => a.rank - b.rank).map((r) => r.item),
  };
}

function primary(p: Page) {
  const key = pageKey(p.url, host(p.url));
  return (
    key === "/" ||
    /^\/(?:fa\/)?(?:contact(?:-us)?|تماس(?:-با-ما)?)$/i.test(decodeURI(key)) ||
    p.title.startsWith("تماس با ما")
  );
}
const pageUrls = (rows: Page[]) => rows.map((p) => p.url);
export function localChecks(pages: Page[]): MarketCheck {
  const items: Item[] = [];
  const main = pages.filter(primary);
  const gaps = pages.filter((p) => !p.phone);

  const important = gaps.filter(primary);
  if (important.length)
    items.push({
      title: "تماس مستقیم را در صفحات اصلی فعال کنید",
      detail:
        "در کد این صفحات لینک تماس تلفنی پیدا نشد. شمارهٔ تأییدشده را به دکمهٔ تماس وصل کنید و روی موبایل باز شدن شماره‌گیر را بسنجید.",
      sources: pageUrls(important),
    });
  if (main.length && !pages.some((p) => p.localSchema))
    items.push({
      title: "اطلاعات ساختاریافتهٔ کسب‌وکار محلی را بررسی کنید",
      detail:
        "در نمونهٔ خوانده‌شده نوع محلی شناخته‌شده‌ای پیدا نشد. در صورت تناسب، مشخصات تأییدشده و قابل مشاهده را در صفحهٔ معرفی کسب‌وکار ثبت و اعتبارسنجی کنید. نشانی یا شعبهٔ فرضی اضافه نکنید.",
      sources: pageUrls(main),
    });
  const services = gaps.filter(
    (p) =>
      !primary(p) &&
      !/\/(?:category|tag|author|about(?:-us)?)\/|archives|درباره ما/i.test(
        p.url + " " + p.title,
      ),
  );
  if (services.length)
    items.push({
      title: "مسیر تماس را در صفحات خدمات بررسی کنید",
      detail:
        "این صفحات لینک تماس تلفنی ندارند. در صفحه‌هایی که هدفشان ثبت سفارش است، کنار توضیح خدمت یک راه تماس مستقیم قرار دهید.",
      sources: pageUrls(services),
    });
  return {
    urls: pageUrls(pages),
    items,
    note:
      "در " +
      fa(pages.length) +
      " صفحه، " +
      fa(pages.length - gaps.length) +
      " صفحه لینک تماس و " +
      fa(pages.filter((p) => p.localSchema).length) +
      " صفحه نشانهٔ ساختاریافتهٔ محلی داشتند. " +
      (items.length
        ? "ترتیب پیشنهادی بر اساس دسترسی به تماس و نوع صفحه است."
        : "برای این موارد اولویت اصلاح مشخصی پیدا نشد.") +
      " رتبهٔ نقشه سنجیده نشد." +
      (pages.every((p) => p.telCount !== undefined)
        ? " کل پیوندهای tel در نمونه · " +
          fa(pages.reduce((a, p) => a + (p.telCount ?? 0), 0))
        : ""),
  };
}

// Older reports have a base URL and one bare URL immediately under each page heading.
export async function checkStoredMarket(
  run: SkillRun | undefined,
  domain: string | null,
): Promise<MarketCheck | null> {
  if (
    !domain ||
    !run ||
    !(run.name === "local-seo" || run.name === "link-prospecting")
  )
    return null;
  const local = run.name === "local-seo";
  const urls = reportUrls(run, domain, local);
  if (!urls.length) return null;
  const pages = (await Promise.all(urls.map(inspect))).filter(
    (p): p is Page => !!p,
  );
  if (!pages.length) return null;
  const unique = [...new Map(pages.map((page) => [page.url, page])).values()];
  const check = local
    ? localChecks(unique)
    : await prospectChecks(
        unique,
        domain.includes("://") ? domain : "https://" + domain + "/",
      );
  return {
    ...check,
    note:
      "از " +
      fa(urls.length) +
      " نشانی گزارش، " +
      fa(unique.length) +
      " صفحهٔ مستقل خوانده شد. " +
      check.note,
  };
}

function reportUrls(run: SkillRun, domain: string, local: boolean) {
  const base = /^صفحهٔ مبنا · (https?:\/\/\S+)$/m.exec(run.report)?.[1];
  if (!base || !pageKey(base, domain)) return [];
  const candidates =
    run.marketCheck?.urls ??
    Array.from(
      run.report.matchAll(/^\*\*[^\n]+\*\*\r?\n\r?\n(https?:\/\/\S+)$/gm),
      (m) => m[1],
    );
  return (
    local
      ? [...new Set(candidates.filter((u) => pageKey(u, domain)))]
      : externalUrls(domain, candidates)
  ).slice(0, 5);
}

// Only all-zero aggregates imply absence on each named page. Never infer which
// pages are missing a signal from a nonzero count or modify the persisted run.
export function withStoredLocalChecks(
  run: SkillRun,
  domain: string | null,
): SkillRun {
  if (
    !domain ||
    run.name !== "local-seo" ||
    run.status !== "reviewed" ||
    run.marketCheck
  )
    return run;
  if (
    !/^محدودهٔ ذکرشده در سایت · [^\n]+\n\nاز [۱-۵] صفحهٔ خوانده‌شده، ۰ صفحه پیوند تماس تلفنی و ۰ صفحه نشانهٔ ساختاریافتهٔ کسب‌وکار محلی داشتند\. رتبهٔ نقشه اندازه‌گیری نشد\.\n\nصفحهٔ مبنا · /u.test(
      run.report,
    )
  )
    return run;
  const urls = reportUrls(run, domain, true);
  if (!urls.length) return run;
  const sample = localChecks(
    urls.map((url) => ({
      url,
      phone: false,
      localSchema: false,
      title: "",
      excerpt: "",
    })),
  );
  return {
    ...run,
    marketCheck: {
      ...sample,
      note:
        "طبق گزارش ذخیره‌شده، در نمونهٔ آن زمان لینک تماس یا نشانهٔ ساختاریافتهٔ محلی پیدا نشد. اولویت‌ها برای " +
        fa(urls.length) +
        " صفحهٔ نام‌برده در گزارش محاسبه شده‌اند.",
    },
  };
}
