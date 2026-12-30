# گزارش فاز اول معرفی سایت به هوش مصنوعی

## AV-00 • تطبیق نسخه

شاخهٔ محلی codex/ai-visibility-phase-one از cb4a6f64d95d5b0f84ae7acd85e0de12ec9534f4 ساخته شد. checkout تمیز بود. نام مخزن در پیشنهاد Ali2024 بود. مخزن عملیاتی Ali252580/seo-machine است. SHA شاخهٔ main و دو رکورد GitHub Deployments شمارهٔ 8928813588 برای API و 8928703501 برای وب یکسان بودند. وضعیت Vercel موفق و اجرای CI شمارهٔ 52505369416 سبز بود. هیچ push یا دیپلوی در این مرحله انجام نمی‌شود.

| حوزه              | محل ادغام و آزمون پایه                                                                                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| پروژه و سازمان    | src/serverFunctions/middleware.ts، requireProjectContext، projects.test.ts و gscConnections                                                                             |
| پرچم و نقش        | src/server/features/accountPolicy.ts، src/lib/org-permissions.ts و items.test.ts                                                                                        |
| خزش و صف          | nodeAuditRunner.ts و nodeCrawlState.ts با checkpoint و lease، nodeAuditRunner.test.ts. فقط مصرف snapshot تکمیل‌شده. نمره‌دهی محدود محلی همگام است و صف خارجی نمی‌خواهد. |
| زمان‌بندی         | vercel.json و scheduledRankChecks.test.ts. این فاز کاری زمان‌بندی نمی‌کند.                                                                                              |
| تاریخچه و کیف پول | admin-actions.ts و runBatch، admin-overview.test.ts و usage-ledger.test.ts. فاز اول برداشت ندارد.                                                                       |
| زبان و خروجی      | رابط فارسی موجود و Intl، src/client/lib/csv.ts و csv.test.ts                                                                                                            |
| داده              | Drizzle برای D1 و PostgreSQL، schema-parity.test.ts. تاریخچهٔ خصوصی در محتوای SAM قرار نمی‌گیرد.                                                                        |

۸ فایل تست پایه، ۳۵۹ تست موفق. دستورها در انتهای گزارش آمده‌اند. سرویس‌های پولی brand-lookup و prompt-explorer و اجراکنندهٔ اختصاصی Live Rank مستقل باقی می‌مانند. مبنا با فایل‌های workflow و vercel.json تطبیق داده شد. build:vercel مهاجرت انجام می‌دهد و نباید روی دادهٔ واقعی اجرا شود.

## روش خواندن گزارش

مبنا و شواهد AV-00 برای همهٔ ردیف‌ها مشترک‌اند. در هر مرحله آزمون متناظر در `src/server/features/visibility/avNN.test.ts` است. نام فایل‌های کوتاه به پوشهٔ visibility در src/server/features، src/shared یا src/client/features اشاره دارند. تمام اجراها محلی بودند. در ممیزی نمونه تعداد درخواست HTTP بیرونی صفر و هزینهٔ سرویس و برداشت از کیف پول صفر بود. خواندن فرادادهٔ گیت‌هاب و منابع فنی برای بازبینی با اجرای ممیزی فرق دارد.

## AV-01 • یک تست موفق

در Sidebar، navigation/items، accountAccess، accountPolicy، access.ts، useVisibility.ts و src/serverFunctions/visibility.ts مسیر `/p/$projectId/ai-visibility` به کنترل دسترسی پروژه وصل شد. در پروژه‌های مجاز، زیرمنوی هوش مصنوعی به‌صورت پیش‌فرض فعال است. مقدار صریح `AI_VISIBILITY=false` آن را خاموش می‌کند و `project:<id>` دسترسی را به همان پروژه محدود می‌کند. مهمان و حساب محدود رد می‌شوند. عضو فقط خواندن و مالک یا مدیر مجوز مدیریت دارند. برای تکرار، در محیط آزمایشی ابتدا بدون پرچم و سپس بعد از مهاجرت با پرچم و نقش‌های متفاوت وارد پروژه شوید. گام بعد ثبت پروفایل است.

## AV-02 • یک تست موفق

profile.ts، scope.ts، urls.ts و store.ts قرارداد پروفایل و فهرست رقیب، تطبیق دامنه با اتصال ثبت‌شدهٔ سرچ کنسول و نسخهٔ مورد انتظار را پیاده می‌کنند. پیشنهادها از projectCompetitors خوانده می‌شوند. در دو پنجره یک پروفایل فارسی را ویرایش کنید. ذخیرهٔ دوم روی نسخهٔ قدیمی با CONFLICT رد می‌شود. در تست، نام بدون تغییر برگشت و سازمان نامعتبر رد شد. تطبیق محلی به رکورد اتصال اتکا دارد و اعتبار توکن را آنلاین بررسی نمی‌کند.

تنها تغییر پایگاه برای همهٔ تیکت‌ها جدول visibility_records، ایندکس‌ها و ثبت در journal است. فایل‌های `drizzle/0065_ai_visibility.sql` و `drizzle-pg/0046_ai_visibility.sql` همراه تعریف‌های audit.schema و schema.ts هستند. پروفایل، ممیزی و مشخصات خروجی در محدودهٔ سازمان، پروژه و میزبان ذخیره می‌شوند. ثبت تغییر از auditedChange استفاده می‌کند. حذف پروژه سابقهٔ وابسته را حذف می‌کند. قبل از نمونه‌گیری، پروفایل را تأیید کنید.

## AV-03 • دو تست موفق

sample.ts و catalog.ts انتخاب قطعی حداکثر ۵۰ نشانی و قواعد مستقل عامل‌ها را فراهم می‌کنند. اولویت با خانه، درباره، تماس و صفحات منتخب است. مسیر /roof برای OAI-SearchBot در خط ۲ بسته و برای Googlebot مجاز بود. خطای دریافت با نبود فایل یکی نیست. پیشنهاد دقیق خانه فقط برای گروه مستقل عامل جست‌وجو و پس از شبیه‌سازی نمایش داده می‌شود. گروه مشترک یا عمومی پیشنهاد نمی‌گیرد. شبیه‌سازی فقط نمونه را پوشش می‌دهد.

مراجع بازبینی عامل‌ها در catalog.ts ثبت شده‌اند. [OpenAI](https://developers.openai.com/api/docs/bots)، [Google](https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers)، [Google Extended](https://developers.google.com/crawling/docs/google-extended)، [Perplexity](https://docs.perplexity.ai/docs/resources/perplexity-crawlers)، [Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) و [Bing](https://www.bing.com/webmasters/help/which-crawlers-does-bing-use-8c184ec0).

## AV-04 • دو تست موفق

observe، collect، proof، rules و audits به nodeAuditRunner، nodeCrawlState و site-audit-workflow-helpers وصل شدند. پس از تأیید پروفایل، خزش عادی Node را کامل کنید. مجوز و عضویت در شروع اجرای worker بررسی می‌شود. نشانه‌های ساختاری از HTML همان خزش استخراج می‌شوند. HTML خام جدیدی ذخیره نمی‌شود. گزارش از snapshot تکمیل‌شده استفاده می‌کند. برای خزش‌های قدیمی یا بعد از تغییر پروفایل، شواهد وابسته ممکن است نامعلوم بمانند. سنجش ساختاری جای بازبینی محتوایی را نمی‌گیرد.

در R1 تا R10، وزن‌های ۶۰ موفق، ۲۰ ناموفق و ۲۰ نامعلوم امتیاز ۷۵ و پوشش ۸۰٪ دادند. زیر ۷۰٪ و در مخرج صفر نمرهٔ نهایی صادر نشد. مانع خانه مستقل از نمره بررسی می‌شود. آزمون مسدود بودن عامل آموزشی از نمرهٔ جست‌وجو جداست.

## AV-05 • یک تست موفق

در Visibility، Profile، Findings، AccessHelp و messages کارت‌ها، راه رفع، فیلتر و تاریخچه اضافه شدند. «بررسی آمادگی سایت» را بزنید و «مشاهده راه رفع» را باز کنید. شمارهٔ خط، شاهد و اقدام قابل مشاهده‌اند. راهنمای نقشهٔ سایت امکان کپی آدرس مشاهده‌شده را می‌دهد. اعتبار یا ارسال آن تأیید نمی‌شود. گزارش نشان‌دهندهٔ آمادگی است و حضور واقعی برند در پاسخ مدل را اثبات نمی‌کند.

## AV-06 • یک تست موفق

در بخش ابزارها «ساخت پیش‌نویس‌ها» را بزنید. artifacts و tools خروجی معرفی، Organization، FAQ وابسته به پاسخ قابل‌مشاهده و llms.txt آزمایشی را می‌سازند. Tools و compare مقایسهٔ محلی خط‌به‌خط با متن فعلی را فراهم می‌کنند. JSON خوانده شد، تعارض شناسه پیشنهاد ناسازگار را متوقف کرد و لینک خصوصی و توکن‌دار حذف شد. انتشار فایل‌ها دستی و نیازمند بازبینی مالک است.

## AV-07 • یک تست یکپارچه همراه سناریوی مرورگر موفق

export، filters و Export فیلتر مشترک و CSV فارسی UTF-8 دارند. در آزمون دو سازمان، درخواست تکراری همان نتیجه را داد، استفادهٔ متفاوت از همان کلید رد شد و دسترسی بین دو پروژه، دانلود غیرمجاز و اجرای جمع‌آوری بعد از لغو عضویت مسدود شدند. تاریخچهٔ قبلی با رفع مانع در نمونهٔ دوم حفظ شد. در Chrome از صفحه‌کلید، فیلتر شدت، بررسی دوباره و انتخاب گزارش قدیم استفاده شد. اسکریپت e2e/ai-visibility.smoke.mjs دادهٔ موتور واقعی SQLite را با نشست و ارتباط سرور شبیه‌سازی‌شده نمایش می‌دهد. درخواست بیرونی مرورگر مسدود بود. این آزمون ورود واقعی و استقرار کامل را پوشش نمی‌دهد.

## اجرا و بازگشت

فرمان‌های PowerShell از ریشهٔ checkout با Node 24 اجرا شدند. برای آزمون تکی NN را با 00 تا 07 جایگزین کنید. اجرای Chrome به نصب مرورگر نیاز دارد.

```powershell
node node_modules/vitest/vitest.mjs run src/db/schema-parity.test.ts src/client/lib/csv.test.ts src/server/features/audit/services/nodeAuditRunner.test.ts src/server/features/projects/services/projects.test.ts src/server/features/rank-tracking/services/scheduledRankChecks.test.ts src/server/billing/usage-ledger.test.ts src/server/billing/admin-overview.test.ts src/client/navigation/items.test.ts --maxWorkers=2
node node_modules/vitest/vitest.mjs run src/server/features/visibility/avNN.test.ts
$env:AV_E2E="1"
node node_modules/vitest/vitest.mjs run src/server/features/visibility/ src/server/workflows/site-audit-workflow-helpers.test.ts src/server/features/accountPolicy.test.ts src/db/schema-parity.test.ts src/client/lib/csv.test.ts src/server/features/audit/services/nodeAuditRunner.test.ts src/server/features/projects/services/projects.test.ts src/server/features/rank-tracking/services/scheduledRankChecks.test.ts src/server/billing/usage-ledger.test.ts src/server/billing/admin-overview.test.ts src/client/navigation/items.test.ts --maxWorkers=2 --testTimeout=90000
node node_modules/knip/bin/knip.js
node node_modules/typescript/bin/tsc --noEmit --incremental --tsBuildInfoFile "$env:TEMP/seo-sprint-release.tsbuildinfo"
$env:AI_VISIBILITY="true"
node node_modules/vite/bin/vite.js build
```

برای بازگشت، پرچم سرور را خاموش و پردازش‌ها را مجدداً راه‌اندازی کنید. در صورت نیاز کد مبنا را برگردانید. جدول افزوده و تاریخچه را نگه دارید. صف، زمان‌بندی و رزرو مالی جدیدی ایجاد نشده است. هیچ مهاجرتی در محیط اشتراکی یا واقعی انجام نشد. پیش از هر انتشار باید PostgreSQL آزمایشی، نشست واقعی و خزش آزمایشی بررسی شوند. AV-08 و اتصال‌ها و پرداخت‌های مراحل بعد خارج از این تغییرند.

## جمع‌بندی کنترل‌ها

۱۰ آزمون اختصاصی در ۸ فایل و ۳۹۱ آزمون مرتبط در ۱۰ فایل دیگر موفق بودند. مهاجرت‌های SQLite از ابتدا در حافظه اجرا شدند. بررسی تطابق schema، کنترل TypeScript، Knip و oxlint --type-aware روی فایل‌های تغییرکرده موفق بودند. بیلد Vite محلی موفق بود و دربارهٔ annotation وابستگی Zod هشدار غیرمسدودکننده داد. بعد از اصلاح مقایسهٔ متنی و پاسخ منفی بررسی قابلیت، تست‌های منتخب و بررسی تایپ اجرا شدند و پس از این دو ویرایش بیلد کامل تکرار نشد. کل مجموعهٔ CI، انسداد سراسری شبکه در CI، اجرای مهاجرت روی PostgreSQL و تست آنلاین انجام نشده‌اند. برای AV-00 آزمون آفلاین وجود شواهد مبنا و نقاط اتصال را می‌سنجد. تطبیق زندهٔ شناسه‌ها در ابتدای کار انجام شد.

## کنترل پیش از انتشار محدود

پرچم AI_VISIBILITY مقدار project:<projectId> را برای فعال‌سازی فقط در یک پروژه می‌پذیرد. مقدار true سراسری است. نبود پرچم قابلیت را در پروژه‌های مجاز فعال می‌کند و مقدار false آن را غیرفعال می‌کند. کنترل در سرور و خزش اعمال می‌شود. در اجرای کامل محلی ۲۳۳۲ تست موفق و دو تست اختیاری SAM غیرفعال بودند. مهاجرت ۴۷ نسخه روی PostgreSQL موقت و اجرای دوباره، متن فارسی، کلید یکتا و حذف وابسته موفق بودند. پس از تغییر پرچم ۴۰۱ آزمون منتخب از جمله مرورگر مجدداً پاس شدند.

## بازبینی در محیط عملیاتی

نسخهٔ اولیهٔ چکادبام از اطلاعات پروژه، شناخت‌نامه با شاهد عمومی، صفحات کلیدی و آخرین خزش پر شد. پذیرش مقدار خالی سؤال و پاسخ همراه فاصله در Chrome آزموده شد. دو گزارش v1 با پوشش ۳۵٫۲٪ و ۴۴٫۲٪ در تاریخچه باقی ماندند. در v2 اولویت‌های صریح حفظ می‌شوند و بقیهٔ نمونه از صفحات واقعاً خزیده‌شده انتخاب می‌شود. تطبیق ارقام هگز در نشانی‌ها و لحاظ پیوند داخلی برای R5 اضافه شد. گزارش‌های قبلی بدون تغییر قابل خواندن‌اند. تست مهمان اکنون زمان انقضا را با الگوی تاریخ و بقیهٔ فیلدها را با مقدار دقیق می‌سنجد.


