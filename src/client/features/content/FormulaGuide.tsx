import { articleFormula } from "@/shared/articleFormula";
export function FormulaGuide() {
  return (
    <div className="my-3 leading-7">
      <ol className="mt-2 list-inside list-decimal space-y-2">
        {articleFormula.map(([label, rule]) => (
          <li key={label}>
            <strong>{label}</strong>
            <p className="text-base-content/80">{rule}</p>
          </li>
        ))}
      </ol>
      <p className="mt-3 border-t border-base-300 pt-2">
        پیش از تأیید طرح، نام منابع و متن گزیده‌ها را با ادعاهای هر بخش تطبیق
        دهید. پس از انتشار، تغییر کلیک، نمایش، نرخ کلیک و جایگاه همان عبارت و
        صفحه را با دورهٔ قبلی بسنجید.
      </p>
      <div className="mt-2 flex flex-wrap gap-x-4 text-xs">
        <a
          className="link"
          href="https://ahrefs.com/blog/search-intent/"
          target="_blank"
          rel="noopener noreferrer"
        >
          تشخیص هدف جست‌وجو در Ahrefs
        </a>
        <a
          className="link"
          href="https://www.semrush.com/blog/keyword-mapping/"
          target="_blank"
          rel="noopener noreferrer"
        >
          نقشهٔ کلمات در Semrush
        </a>
        <a
          className="link"
          href="https://developers.google.com/search/docs/fundamentals/creating-helpful-content"
          target="_blank"
          rel="noopener noreferrer"
        >
          محتوای مفید از نگاه گوگل
        </a>
      </div>
    </div>
  );
}
