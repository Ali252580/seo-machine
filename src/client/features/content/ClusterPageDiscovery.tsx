import { LoadingStatus } from "@/client/components/LoadingStatus";
import { useState } from "react";
import { ClusterFileUpload } from "./ClusterFileUpload";
import { DiscoveryResults, type DiscoveryActions } from "./DiscoveryResults";
import { gscConnectionOptions } from "@/client/features/integrations/googleConnectionQueries";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { discoverClusterPages } from "@/serverFunctions/contentClusters";
import {
  clusterSearchTopic,
  type DiscoveredClusterPage,
} from "@/shared/contentClusters";

export function ClusterPageDiscovery({
  projectId,
  onPages,
  actions,
}: {
  projectId: string;
  actions?: DiscoveryActions;
  onPages: (pages: DiscoveredClusterPage[]) => void;
}) {
  const [source, setSource] = useState<"sitemap" | "gsc" | "wordpress">(
    "sitemap",
  );
  const [search, setSearch] = useState("");
  const topic = clusterSearchTopic(search);
  const invalid = topic.length > 100 || /^https?:\/\//i.test(topic);
  const connection = useQuery({
    ...gscConnectionOptions(projectId),
    enabled: source === "gsc",
  });
  const disconnected = source === "gsc" && connection.data?.connected === false;
  const discover = useMutation({
    mutationFn: (method: typeof source) =>
      discoverClusterPages({ data: { projectId, source: method, search } }),
    onSuccess: onPages,
  });
  const blocked =
    invalid ||
    discover.isPending ||
    (source === "gsc" &&
      (disconnected || connection.isPending || connection.isError));
  const googleCount =
    discover.data?.filter((page) => page.sources?.includes("gsc")).length ?? 0;
  return (
    <div className="space-y-3">
      {!actions?.locked && (
        <ClusterFileUpload projectId={projectId} onPages={onPages} />
      )}
      <label className="block space-y-2">
        <span>
          {actions
            ? "صفحات نقشه را از کجا پیدا کنیم؟"
            : "صفحات سایت را از کجا پیدا کنیم؟"}
        </span>
        <select
          className="select select-bordered w-full"
          value={source}
          disabled={discover.isPending}
          onChange={(event) => {
            setSource(event.target.value as typeof source);
            discover.reset();
          }}
        >
          <option value="sitemap">نقشهٔ سرچ کنسول و لینک‌های سایت</option>
          <option value="gsc">عبارت‌ها و صفحات سرچ کنسول</option>
          <option value="wordpress">وردپرس — نیازمند اتصال وردپرس</option>
        </select>
      </label>
      {source === "gsc" && (
        <div className="rounded-lg bg-base-200 p-3 text-sm leading-7">
          <p>
            صفحاتی را پیدا کنید که در گزارش عملکرد گوگل در ۲۸ روز گذشته دیده
            شده‌اند. دسته‌بندی و منوی سایت هم جداگانه بررسی می‌شوند.
          </p>
          <p>
            {connection.data?.siteUrl ? (
              <>
                سایت متصل · <bdi>{connection.data.siteUrl}</bdi>
              </>
            ) : disconnected ? (
              "برای این پروژه سایتی در سرچ کنسول انتخاب نشده است."
            ) : connection.isError ? (
              "وضعیت اتصال دریافت نشد."
            ) : (
              <LoadingStatus>در حال بررسی اتصال…</LoadingStatus>
            )}
          </p>
          {(disconnected || connection.isError) && (
            <Link
              className="link"
              to="/p/$projectId/settings/integrations"
              params={{ projectId }}
            >
              بررسی اتصال سرچ کنسول
            </Link>
          )}
        </div>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer">
          روش شناسایی و محدودیت منابع
        </summary>
        <p className="text-sm leading-7 text-base-content/70">
          {source === "sitemap"
            ? "نقشهٔ عمومی دامنهٔ همین پروژه و نقشه‌های زیرمجموعه بررسی می‌شوند؛ حداکثر ۲۰۰ نشانی از ۸ فایل. نیازی به رمز یا دسترسی سایت نیست. اگر نقشه پیدا نشود فقط صفحهٔ اصلی پیشنهاد می‌شود."
            : source === "gsc"
              ? "حداکثر ۵۰۰ ردیف صفحه و عبارت جست‌وجو در ۲۸ روز گذشته دریافت می‌شود. این منبع همهٔ صفحات سایت را پوشش نمی‌دهد و فقط به اتصال سرچ کنسول نیاز دارد."
              : "از وردپرس متصل، حداکثر ۵۰ برگه و ۵۰ نوشته در هر جست‌وجو دریافت می‌شود؛ فقط موارد منتشرشده نمایش داده می‌شوند."}
          {source !== "wordpress" &&
            " عنوان حداکثر ۱۲ صفحه خوانده می‌شود؛ نام سایر صفحات از نشانی استخراج می‌شود. وجود نشانی در این منابع تأیید انتشار یا سلامت فعلی صفحه نیست."}
        </p>
        <p className="text-sm">
          صفحات دریافت‌شده برای پیشنهاد لینک داخلی در نگارش‌های بعدی همین سایت
          ذخیره می‌شوند؛ ساخت گروه برای استفاده از آن‌ها الزامی نیست.
        </p>
        <p className="text-sm leading-7">
          در هر روش، دسته‌بندی‌ها و منوی عمومی سایت هم بررسی می‌شوند. تا ۱۰۰
          دسته و ۱۰۰ مقاله از API عمومی وردپرس و صفحهٔ اولِ حداکثر ۸ دسته خوانده
          می‌شود؛ نیازی به رمز نیست. دسته‌بندی، نامزد پیلار است و لزوماً مقالهٔ
          مرجع نیست.
        </p>
      </details>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!blocked) discover.mutate(source);
        }}
      >
        <input
          className="input input-bordered min-w-0 w-full sm:flex-1"
          aria-label="موضوع یا آدرس صفحه"
          placeholder="عنوان یا نشانی صفحه (اختیاری)"
          value={search}
          maxLength={4000}
          disabled={discover.isPending}
          onChange={(event) => {
            setSearch(event.target.value);
            discover.reset();
          }}
        />
        <button className="btn btn-primary" disabled={blocked}>
          {discover.isPending ? (
            <LoadingStatus>در حال شناسایی صفحه‌ها…</LoadingStatus>
          ) : source === "gsc" ? (
            "پیدا کردن صفحات دیده‌شده در گوگل"
          ) : source === "sitemap" ? (
            "بررسی نقشهٔ سایت"
          ) : (
            "دریافت صفحات وردپرس"
          )}
        </button>
      </form>
      {topic !== search.trim() && (
        <p className="text-sm">
          موضوع استخراج‌شده: «{topic || "همهٔ موضوع‌ها"}». این جست‌وجوی متنی
          است، نه دریافت اعضای دسته‌بندی.
        </p>
      )}
      {invalid && (
        <p role="alert" className="text-error">
          موضوع باید حداکثر ۱۰۰ نویسه یا یک آدرس معتبر باشد.
        </p>
      )}
      {discover.error && (
        <div role="alert" className="text-error">
          <p>
            {source === "sitemap"
              ? "دریافت نقشه انجام نشد؛ دامنهٔ پروژه و دسترسی عمومی سایت را بررسی کنید."
              : "دریافت صفحات انجام نشد؛ اتصال منبع انتخاب‌شده و دسترسی حساب را بررسی کنید. روش نقشهٔ سایت به اتصال نیاز ندارد."}
          </p>
          {source !== "sitemap" && (
            <Link
              className="link"
              to="/p/$projectId/settings/integrations"
              params={{ projectId }}
            >
              بررسی اتصال‌ها
            </Link>
          )}
        </div>
      )}
      {discover.isSuccess && (
        <>
          <div role="status" className="space-y-2 text-sm leading-7">
            {source === "gsc" ? (
              <>
                <p>
                  {googleCount.toLocaleString("fa-IR")} صفحهٔ یکتا از سرچ کنسول
                  ·{" "}
                  {(discover.data.length - googleCount).toLocaleString("fa-IR")}{" "}
                  صفحهٔ دیگر فقط از ساختار سایت
                </p>
                {!googleCount && (
                  <>
                    <p>
                      در داده‌های سرچ کنسولِ این بازه، صفحه‌ای مطابق این جست‌وجو
                      پیدا نشد. برای دیدن صفحات تازه یا کم‌نمایش، نقشهٔ سایت را
                      هم بررسی کنید.
                    </p>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => {
                        setSource("sitemap");
                        discover.mutate("sitemap");
                      }}
                    >
                      بررسی نقشهٔ سایت
                    </button>
                  </>
                )}
              </>
            ) : discover.data.length ? (
              <p>
                {discover.data.length.toLocaleString("fa-IR")} صفحهٔ یکتا پیدا
                شد.
              </p>
            ) : (
              <p>
                صفحه‌ای پیدا نشد. موضوع را خالی کنید یا منبع دیگری را بررسی
                کنید.
              </p>
            )}
          </div>
          {!!discover.data.length && (
            <DiscoveryResults pages={discover.data} actions={actions} />
          )}
        </>
      )}
    </div>
  );
}
