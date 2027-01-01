import { pageHead } from "@/shared/publicSite";
import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/client/components/LegalPage";
const title = "راهنمای شروع کار با SEO Machine",
  description = "از ثبت دامنه تا بررسی نتیجهٔ تغییرات سئو در یک پروژه.";
export const Route = createFileRoute("/docs")({
  head: () => pageHead("/docs", title + " | SEO Machine", description),
  component: () => (
    <LegalPage title={title} description={description}>
      <section>
        <h2>۱. پروژه و دامنه</h2>
        <p>
          پروژه را انتخاب کنید و دامنهٔ اصلی را ثبت کنید. در شناخت‌نامه، نام
          برند و خدمات را وارد کنید یا پس از بررسی سقف مصرف، تحلیل سایت را اجرا
          کنید. پیشنهادها را با اطلاعات واقعی کسب‌وکار تطبیق دهید.
        </p>
      </section>
      <section>
        <h2>۲. دسترسی به داده</h2>
        <p>
          در اتصالات پروژه، حساب گوگل و سپس سایت متناظر سرچ کنسول و شناسهٔ درست
          آنالیتیکس را انتخاب کنید. نبود داده در یک بازه به معنی صفر بودن ترافیک
          نیست.
        </p>
      </section>
      <section>
        <h2>۳. اصلاح و سنجش</h2>
        <p>
          در پیشنهادها، صفحه و دلیل اولویت را ببینید. پیش از تغییر، یک گزارش
          نهایی خصوصی نگه دارید. پس از تغییر، خزش را تکرار و گزارش‌ها را برای دو
          بازهٔ هم‌طول و جدا مقایسه کنید. ساخت گزارش محتوایی در سایت شما منتشر
          نمی‌کند.
        </p>
        <a href="/pricing">راهنمای هزینه‌ها</a>
      </section>
    </LegalPage>
  ),
});
