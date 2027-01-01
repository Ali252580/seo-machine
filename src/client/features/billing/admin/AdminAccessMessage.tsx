import { signOutAndRedirect, useSession } from "@/lib/auth-client";
import { getSignInHrefForLocation } from "@/lib/auth-redirect";
export function AdminAccessMessage({
  hosted,
  reason,
  checking,
  retry,
}: {
  hosted: boolean;
  reason?: string;
  checking: boolean;
  retry: () => void;
}) {
  const { data: session } = useSession();
  const email = session?.user?.email;
  const denied = reason === "FORBIDDEN";
  return (
    <main
      className="mx-auto mt-6 max-w-lg space-y-3 rounded-xl border border-base-300 bg-base-100 p-5 text-sm leading-7"
      data-ph-mask=""
      dir="rtl"
    >
      <h1 className="text-xl font-semibold">
        دسترسی به پنل مدیریت برقرار نیست
      </h1>
      <p role="alert">
        {denied
          ? "این حساب به پنل مدیریت سامانه دسترسی ندارد. مدیریت پروژه با مدیریت سامانه متفاوت است."
          : "برای ادامه، دوباره با حساب مدیر وارد شوید."}
      </p>
      {denied && email ? (
        <p>
          ایمیل حساب فعلی:{" "}
          <span dir="ltr" className="wrap-anywhere">
            {email}
          </span>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {hosted && (
          <button
            type="button"
            className="btn btn-primary min-h-11"
            onClick={() => {
              if (denied) signOutAndRedirect();
              else
                window.location.assign(
                  getSignInHrefForLocation(window.location),
                );
            }}
          >
            {denied ? "خروج و ورود با حساب دیگر" : "ورود دوباره"}
          </button>
        )}
        {denied && (
          <button
            type="button"
            className="btn btn-outline min-h-11"
            disabled={checking}
            onClick={retry}
          >
            {checking ? "در حال بررسی…" : "بررسی دوبارهٔ دسترسی"}
          </button>
        )}
      </div>
    </main>
  );
}
