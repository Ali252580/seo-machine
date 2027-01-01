import { pageHead } from "@/shared/publicSite";
import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/client/components/LegalPage";
const title = "تعرفه و شارژ اکانت",
  description =
    "هزینهٔ استفاده از SEO Machine با اعتبار محاسبه می‌شود. هزینهٔ هر ابزار به نوع و حجم درخواست بستگی دارد.";
export const Route = createFileRoute("/pricing")({
  head: () => pageHead("/pricing", title + " | SEO Machine", description),
  component: () => (
    <LegalPage title={title} description={description}>
      <section>
        <h2>سرعت سایت</h2>
        <p>
          هر سنجش موفق روی یک صفحه و یک دستگاه یک اعتبار مصرف می‌کند. دریافت
          هم‌زمان اطلاعات از چند منبع در همان سنجش، هزینهٔ جداگانه ندارد. نتیجهٔ
          ذخیره‌شده و خطای سنجش هزینه ندارند.
        </p>
      </section>
      <section>
        <h2>ردیابی رتبه</h2>
        <p>
          تعداد عبارت‌ها، دستگاه‌ها، عمق جست‌وجو و فاصلهٔ اجراها را پیش از
          فعال‌سازی برنامه بررسی کنید. ردیابی زنده از مسیر جداگانهٔ سرور متصل،
          اعتبار ردیابی زمان‌بندی‌شده را مصرف نمی‌کند.
        </p>
      </section>
      <section>
        <h2>شناخت سایت و محتوا</h2>
        <p>
          ثبت دامنه و ثبت دستی اطلاعات هزینه‌ای ندارد. برای تحلیل با مدل، سقف
          اعتبار را قبل از شروع تعیین کنید. مانده و گردش حساب را در کیف پول
          ببینید.
        </p>
        <a href="/sign-in">ورود و مشاهدهٔ بسته‌های شارژ</a>
      </section>
    </LegalPage>
  ),
});
