# گزارش اصلاحات مدیریت، امور مالی و کیف پول SEO Machine

مبنای بررسی کد محلی `27a61c1` بود. سه گزارش ۳۴ ردیف دارند. این گزارش دامنهٔ تغییرات و آزمون‌های پیش از انتشار را ثبت می‌کند. آزمون‌ها با دادهٔ ساختگی انجام شدند.

## کیف پول

| ردیف   | تغییر و دامنهٔ آزمون                                                                                                                                                                                                      | محدودیت                                                                                                                                            |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| WAL-01 | مسیر ثبت شناسهٔ عمومی تتر در سرور بسته و نشانی مشترک از رابط حذف شد. مقدار دقیق با شش رقم اعشار کنترل می‌شود.                                                                                                             | بازگشایی به سفارش قبلی با مقصد اختصاصی و تأیید مالکیت از طرف درگاه نیاز دارد.                                                                      |
| WAL-02 | افزایش موجودی و ثبت رسید با کلید یکتای پرداخت و کنترل اکانت در یک تراکنش انجام می‌شود. خطای درج رسید کل تراکنش را برمی‌گرداند. بازیابی روی زمان‌بندهای موجود، حداکثر ۲۰ سفارش در هر نوبت و ۸ تلاش با فاصلهٔ افزایشی دارد. | بازیابی خودکار فقط برای سفارش بانکی جدید دارای قیمت ثبت‌شده و تأیید درگاه است. سوابق قدیمی بدون مدرک و پرداخت‌های معلق برای بازبینی باقی می‌مانند. |
| WAL-03 | قیمت پنج‌دقیقه‌ای یک‌بارمصرف به اکانت، روش، مبلغ، بسته، منبع و نرخ متصل است. تغییر نرخ نیازمند تأیید مجدد است.                                                                                                            | عبور از درگاه واقعی آزمایش نشد.                                                                                                                    |
| WAL-04 | سابقهٔ خرید، اشتراک فعال، اعتبار قابل مصرف و دسترسی نامحدود جدا شدند. دسترسی ابزارهای قبلی بر پایهٔ اعتبار حفظ شد.                                                                                                        | منشأ اعتبار قدیمی بدون سند بازسازی نشد.                                                                                                            |
| WAL-05 | مانده، رزرو و اعتبار قابل استفاده پس از سقف اکانت و کاربر نمایش داده می‌شوند. برای پروژه‌ها مقدار سقف، مصرف و رزرو محاسبه می‌شود.                                                                                         | فهرست رزروهای فعال برای مدیر اکانت ۱۰۰ مورد آخر را نشان می‌دهد.                                                                                    |
| WAL-06 | رزرو عادی ۱۵ دقیقه و مهلت اجرای محدود ۱۲۰ دقیقه است. خودکارسازی فعال مهلت را هر پنج دقیقه تمدید می‌کند. هویت یا مهلت نامعتبر رد می‌شود.                                                                                   | هزینهٔ نامعلوم خودکارسازی به صف بررسی می‌رود. سوابق قدیمی بدون سند تغییر نکرده‌اند.                                                                |
| WAL-07 | وجه نقد، هدیه و اصلاح از هم جدا شدند. ثبت برگشت کامل پس از انجام بازپرداخت بیرونی به رسید، موجودی آزاد کافی و تأیید مستقل نیاز دارد.                                                                                      | هیچ انتقال بانکی برای بازپرداخت انجام نمی‌شود.                                                                                                     |
| WAL-08 | گردش ۷، ۳۰ و ۹۰ روزه با جست‌وجو، صفحه‌بندی سرور، ریز تعرفه و خروجی اضافه شد.                                                                                                                                              | دسترسی عضو عادی به مصرف خودش محدود است.                                                                                                            |
| WAL-09 | کلید کش بر اساس کاربر و اکانت و تطبیق با نشست در سرور است.                                                                                                                                                                | تعویض هم‌زمان اکانت در چند مرورگر واقعی بررسی نشد.                                                                                                 |
| WAL-10 | آزمون ریزهزینه، ثبت هزینهٔ پایه در مصرف صفر و شناسهٔ تعرفه در رویداد مصرف اضافه شد. تعرفهٔ ۱٫۲۸ و هزینهٔ یک اعتبار سرعت حفظ شدند.                                                                                         | شناسهٔ تعرفه برای تک‌تک ردیف‌های تاریخی ثبت نشده است.                                                                                              |
| WAL-11 | گزارش خواندنی `admin-finance-check.sql` و رسید مستقل برای شارژهای جدید اضافه شد.                                                                                                                                          | برای سوابق نامشخص مبلغی حدس زده نمی‌شود. ترتیب واحد تمام رخدادهای تاریخی موجود نیست.                                                               |

## مدیریت مالی

| ردیف  | وضعیت                                                                                                                                                                                                          |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AF-01 | ستون ارزش بسته، افزایش اعتبار، وجه پرداختی و ماندهٔ ثبت‌شده جدا شدند. مثال ۴٬۰۰۰ به اضافهٔ ۱۰٬۰۰۰ با ماندهٔ ۱۴٬۰۰۰ در PostgreSQL محلی آزمایش شد.                                                               |
| AF-02 | مبنای فروش تاریخ تسویه است. مرز مالی را می‌توان بر اساس زمان تهران یا UTC انتخاب کرد. سابقهٔ برگشت و تاریخ‌های نامعلوم جدا هستند.                                                                              |
| AF-03 | مبلغ واقعی بانکی و تتر، وجه دستی، هدیه و اصلاح اعتبار از ارزش تقریبی امروز جداست.                                                                                                                              |
| AF-04 | فیلتر، جست‌وجو و CSV مصرف ردیف‌های فراتر از ۵۰۰ را پوشش می‌دهند. آمار بر اساس کاربر، سازمان، خدمت و ارائه‌دهنده در SQL تجمیع می‌شود.                                                                           |
| AF-05 | جزئیات رسید، مرجع پوشیده، نوع پرداخت، مهلت، سن سفارش، تلاش و زمان تلاش بعدی به پیگیری اضافه شدند. خطای درگاه بدون مدرک به پرداخت موفق تبدیل نمی‌شود.                                                           |
| AF-06 | کارشناس مالی درخواست می‌دهد و مالک مستقل تصمیم می‌گیرد. سقف تأیید دوم از پنل مالک قابل تنظیم است. در صورت تعیین حد در WALLET_DUAL_APPROVAL_CREDITS مقدار سخت‌گیرانه‌تر اعمال می‌شود. مهلت درخواست ۲۴ ساعت است. |
| AF-07 | شمارهٔ روز UTC برای جلوگیری از تکرار، آمار کیف پول مفقود، منفی، پرداخت تأییدشده، رزرو منقضی و برآورد قدیمی ذخیره می‌شود. تلاش ناموفق در صورت دسترسی به پایگاه داده در تاریخچه ثبت می‌شود.                      |
| AF-08 | گزارش ابزار و ارائه‌دهنده تعداد کل، تعداد مشمول هزینه، اعتبار و هزینهٔ پایه را نشان می‌دهد. حاشیهٔ مصرف با سود نقدی متفاوت است.                                                                                |
| AF-09 | کیف پول ثبت‌نشده از صفر جداست. افزایش موجودی روی کیف پول مفقود در سرور رد می‌شود. جدول اکانت‌ها فیلتر و اندازهٔ صفحهٔ ۲۵، ۵۰ و ۱۰۰ دارد. فهرست کامل فعلاً از سرور دریافت می‌شود.                               |

## سایر بخش‌های مدیریت

| ردیف    | وضعیت                                                                                                                                                                                                                                                         |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ADM-E01 | مشخصات مقصد و شناسهٔ انتخاب‌پذیر در تغییر نقش و عضویت نمایش داده می‌شود. فرم شارژ با مانده و شناسهٔ اکانت کنترل می‌شود.                                                                                                                                       |
| ADM-E02 | در PostgreSQL نسخهٔ پیشنهادی، اثر انگشت، منبع، نویسنده و نسخهٔ قبلی ذخیره می‌شوند. نمایش بدون اجرا، بررسی متن، تأیید مالک، کنترل نسخهٔ منقضی و بازگردانی تراکنشی وجود دارند. منبع اعلام‌شده جای امضای ناشر را نمی‌گیرد. غربال متن تضمین ایمنی رفتار مدل نیست. |
| ADM-E03 | پروژهٔ ناقص در صف مجزا دیده می‌شود. هدف نامعتبر رتبه‌گیری زمان‌بندی‌شده پیش از مصرف رد می‌شود. بررسی یکسان همهٔ زمان‌بندها باقی است.                                                                                                                          |
| ADM-E04 | وضعیت اتصال، نمونه، تاریخ موفق و قدمت داده جدا هستند. مجوز GA4 به معنی دریافت قطعی آمار نمایش داده نمی‌شود. آزمون زندهٔ مجوز گوگل انجام نشد.                                                                                                                  |
| ADM-E05 | ماندهٔ صفر یا منفی سرویس‌های رتبه‌گیری در همان نمونهٔ سرور تا پنج دقیقه در انتخاب مسیر اثر دارد. کلید پروژه تغییر مسیر نمی‌دهد. کشور نامعتبر و تلاش دوباره پس از خطای مبهم رد می‌شوند. این حافظه بین نمونه‌های Vercel مشترک نیست.                             |
| ADM-E06 | نگارش، پژوهش موضوع مقاله، طرح کلی، نمایش مدل و بررسی تنظیمات به مسیر رسمی OpenAI محدود شدند. آزمون نبود کلید با سرویس‌های جایگزین تنظیم‌شده انجام شد.                                                                                                         |
| ADM-E07 | مالک اولویت و مهلت پیگیری را تعیین می‌کند. پشتیبان با کنترل نسخه فقط وضعیت و یادداشت پروندهٔ محول‌شده به خودش را تغییر می‌دهد.                                                                                                                                |
| ADM-E08 | تاریخ اولین خرید از زمان تسویه خوانده می‌شود. کنترل حذف حساب‌های داخلی از شاخص‌های رشد قبلاً وجود داشت. پنجره‌های هفتهٔ اول، دوم و چهارم توضیح داده شده‌اند و نمونهٔ ناقص جداست. انتساب همهٔ رویدادها باقی است.                                               |
| ADM-E09 | تغییر نقش پلتفرم با نقش قبلی تطبیق داده می‌شود. آزمون‌های تیم، محدودیت دسترسی و پذیرش انتقال مالکیت بررسی شدند.                                                                                                                                               |
| ADM-E10 | برچسب فارسی، زمان تهران، جست‌وجوی شناسه و دلیل و خروجی CSV فیلترشده برای مالک اضافه شدند. تاریخچه در بازهٔ انتخابی در مرورگر صفحه‌بندی می‌شود.                                                                                                                |
| ADM-E11 | آزمون ۱۰ هزار کاربر و آزمون ۵۰ هزار پروژه با ۱۰۰ هزار ردیف مصرف انجام شد. شمارش و تطبیق پروژه با عبارت جست‌وجو در SQL انجام می‌شود. فهرست ۲۵تایی کاربر حداکثر ۷۵ پروژه برای پیش‌نمایش دریافت می‌کند. مرتب‌سازی نهایی کاربران هنوز در حافظهٔ سرور است.         |
| ADM-E12 | پیگیری امروز در گزارش مدیریت با پیوند به بخش‌های موجود اضافه شد. ۱۳ نمای آزمایشی در Chrome در عرض‌های ۳۲۰، ۳۶۰، ۳۹۰، ۴۳۰، ۷۶۸ و ۱۳۶۶ از نظر سرریز افقی بررسی شدند. این آزمون از خروجی HTML اجزای واقعی و دادهٔ ساختگی استفاده کرد.                            |
| ADM-E13 | تلاش‌های گوگل از رسیدهای موفق و اعتبار مصرفی جداست. تفکیک روز و ماه بر اساس دستگاه و نوع سنجش اضافه شد. دستگاه سوابق قدیمی بدون سند نامعلوم می‌ماند.                                                                                                          |
| ADM-E14 | صف داخلی، مسئولیت‌پذیری شخصی، تعویق ۲۴ ساعته، بازگشایی و دلیل ثبت‌شده افزوده شدند. هیچ پیام بیرونی ارسال نمی‌شود. هشدار تمام سرویس‌های خارجی تحت پوشش نیست.                                                                                                   |

## نتیجهٔ بررسی محلی

- پیش از تغییر، ۱۶۶ تست در ۳۴ فایل موفق شدند.
- در اجرای کامل Vitest، ۲٬۵۱۳ تست در ۴۰۲ فایل موفق شدند و دو تست اختیاری وابسته به سرویس بیرونی اجرا نشدند. در اجرای هدفمند پایانی ۵۴۱ تست در ۳۷ فایل موفق شدند. این تعداد با مجموعهٔ کامل هم‌پوشانی دارد.
- TypeScript و Oxlint بدون خطا بودند. بررسی سرریز افقی روی ۱۳ نمای آزمایشی در شش عرض Chrome با ۷۸ نتیجهٔ موفق انجام شد. کنترل‌ها با خروجی ایستای اجزای React و CSS ساخته‌شدهٔ برنامه بررسی شدند. این نتیجه پوشش تعامل همهٔ دکمه‌ها یا دسترس‌پذیری کامل را اثبات نمی‌کند.
- مهاجرت SQLite با تست‌های برنامه و مهاجرت PostgreSQL در PGlite جداگانه اجرا شد. در PostgreSQL محلی موجودی قبل و بعد از مهاجرت، شارژ، تکرار درخواست، ثبت پیش‌نویس مهارت، فعال‌سازی و بازگردانی کنترل شد. بازگشت تراکنش در خطای ساخت رسید و اجرای هم‌زمان با دادهٔ آزمایشی SQLite بررسی شدند.
- اجرای مستقیم شبکهٔ پرداخت، اتصال جدید به Google یا OpenAI، بررسی زنده با حساب کاربران، ارسال پیام بیرونی، استقرار و مهاجرت پایگاه دادهٔ اصلی انجام نشدند.

## مهاجرت

نسخهٔ Vercel از مهاجرت‌های افزایشی ۰۰۴۷ و ۰۰۴۸ PostgreSQL استفاده می‌کند. معادل D1 آن‌ها ۰۰۶۶ و ۰۰۶۷ است. دستورهای خواندنی فایل admin-finance-check.sql برای تطبیق رسیدها بعد از مهاجرت نوشته شده‌اند. اجرای پیش از مهاجرت به حذف شاخهٔ برگشت اعتبار از پرس‌وجوی اول نیاز دارد. آزمون محلی روی پایگاه دادهٔ جداگانه انجام شد.

## بازگشت

در صورت مغایرت، ابتدا ایجاد پرداخت جدید و بازیابی زمان‌بندی‌شده را متوقف کنید. داده‌های افزوده‌شده و رسیدها را نگه دارید. تا زمان تطبیق سفارش‌های باز، نویسندهٔ قدیمی پرداخت را فعال نکنید. نشانی عمومی تتر نباید دوباره در دسترس قرار گیرد. هیچ اعتبار یا رسیدی را برای بازگشت حذف نکنید.

## فایل‌های تغییرکرده

- `docs/admin-finance-check.sql`
- `docs/admin-finance-review.md`
- `drizzle-pg/0047_payment_evidence.sql`
- `drizzle-pg/0048_usage_evidence.sql`
- `drizzle-pg/meta/_journal.json`
- `drizzle/0066_payment_evidence.sql`
- `drizzle/0067_usage_evidence.sql`
- `drizzle/meta/_journal.json`
- `src/client/features/audit/launch/LaunchView.tsx`
- `src/client/features/billing/AdminSeoSkills.tsx`
- `src/client/features/billing/FreePlanBanner.tsx`
- `src/client/features/billing/HostedPlanGate.tsx`
- `src/client/features/billing/WalletHistory.tsx`
- `src/client/features/billing/WalletPage.test.ts`
- `src/client/features/billing/admin/AccountControls.tsx`
- `src/client/features/billing/admin/AdminBillingPage.test.ts`
- `src/client/features/billing/admin/AdminBillingSummary.tsx`
- `src/client/features/billing/admin/AdminDirectory.tsx`
- `src/client/features/billing/admin/AdminHistory.tsx`
- `src/client/features/billing/admin/AdminLedger.tsx`
- `src/client/features/billing/admin/AdminPage.tsx`
- `src/client/features/billing/admin/AdminReportFilters.tsx`
- `src/client/features/billing/admin/AdminServices.tsx`
- `src/client/features/billing/admin/CustomerDetail.tsx`
- `src/client/features/billing/admin/CustomerHealth.tsx`
- `src/client/features/billing/admin/CustomerOps.tsx`
- `src/client/features/billing/admin/FinanceControls.tsx`
- `src/client/features/billing/admin/Growth.tsx`
- `src/client/features/billing/admin/OrganizationTeam.tsx`
- `src/client/features/billing/admin/PageSpeedQuota.tsx`
- `src/client/features/billing/admin/PendingCredits.tsx`
- `src/client/features/billing/admin/Today.tsx`
- `src/client/features/billing/admin/UserDetails.tsx`
- `src/client/features/billing/admin/WalletAlert.tsx`
- `src/client/features/billing/admin/WalletCreditForm.tsx`
- `src/client/features/billing/admin/filterAdminBilling.ts`
- `src/client/features/billing/admin/format.ts`
- `src/client/features/billing/admin/historyDetails.ts`
- `src/client/features/billing/admin/paymentExport.ts`
- `src/client/features/billing/useBillingAccount.ts`
- `src/client/features/rank-tracking/RankTrackingDomainDetail.tsx`
- `src/db/admin.schema.ts`
- `src/db/billing.schema.ts`
- `src/db/pg/admin.schema.ts`
- `src/db/pg/billing.schema.ts`
- `src/db/schema.ts`
- `src/routes/_app/billing.tsx`
- `src/server/billing/admin-actions.ts`
- `src/server/billing/admin-credit.ts`
- `src/server/billing/admin-directory.ts`
- `src/server/billing/admin-http.ts`
- `src/server/billing/admin-overview.test.ts`
- `src/server/billing/admin-overview.ts`
- `src/server/billing/checkout-quote.ts`
- `src/server/billing/credit-requests.ts`
- `src/server/billing/customer-health.ts`
- `src/server/billing/customer-ops.ts`
- `src/server/billing/daily-wallet.ts`
- `src/server/billing/directory-projects.ts`
- `src/server/billing/finance-control.ts`
- `src/server/billing/group-usage.ts`
- `src/server/billing/growth.ts`
- `src/server/billing/ledger-query.ts`
- `src/server/billing/openAIProjects.ts`
- `src/server/billing/operations.ts`
- `src/server/billing/payment-report.ts`
- `src/server/billing/payments.test.ts`
- `src/server/billing/payments.ts`
- `src/server/billing/provider-balances.ts`
- `src/server/billing/recovery.ts`
- `src/server/billing/reportCases.fixtures.ts`
- `src/server/billing/settlement.ts`
- `src/server/billing/settlementCases.fixtures.ts`
- `src/server/billing/skill-release.test.ts`
- `src/server/billing/skill-release.ts`
- `src/server/billing/spend-controls.ts`
- `src/server/billing/staff-view.ts`
- `src/server/billing/subscription.ts`
- `src/server/billing/usage-cost.test.ts`
- `src/server/billing/usage-cost.ts`
- `src/server/billing/usage-ledger.test.ts`
- `src/server/billing/wallet-limits.ts`
- `src/server/billing/wallet-summary.ts`
- `src/server/features/content/outlineResearch.ts`
- `src/server/features/content/researchWritingTopic.ts`
- `src/server/features/rank-tracking/services/scheduledRankChecks.test.ts`
- `src/server/features/rank-tracking/services/scheduledRankChecks.ts`
- `src/server/features/sam/VercelSamService.ts`
- `src/server/features/sam/automationJournal.ts`
- `src/server/features/speed/runner.ts`
- `src/server/features/speed/workflow.test-utils.ts`
- `src/server/lib/serpapi/availability.test.ts`
- `src/server/lib/serpapi/availability.ts`
- `src/server/lib/serpapi/organic-lookup.test.ts`
- `src/server/lib/serpapi/rank-provider.ts`
- `src/server/lib/serpapi/rank-tracking.ts`
- `src/server/lib/serpapi/serpapi-search.ts`
- `src/server/lib/stageModels.test.ts`
- `src/server/lib/text-model.ts`
- `src/serverFunctions/accountAccess.ts`
- `src/serverFunctions/admin-billing.ts`
- `src/serverFunctions/admin-speed.ts`
- `src/serverFunctions/billing.ts`
- `src/serverFunctions/finance.ts`
- `src/serverFunctions/liveRank.test.ts`
- `src/serverFunctions/liveWriting.ts`
- `src/shared/creditRequest.ts`
- `src/shared/customerOps.ts`
- `src/shared/financeRange.ts`
- `src/shared/rank-tracking.ts`
