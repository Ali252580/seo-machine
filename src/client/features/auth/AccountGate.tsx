import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "@tanstack/react-router";
import { useSession, signOutAndRedirect } from "@/lib/auth-client";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { getErrorCode } from "@/client/lib/error-messages";
import { myRestrictions } from "@/serverFunctions/accountAccess";
import { allowedPath } from "@/shared/accountAccess";
const Restrictions = createContext<readonly string[]>([]);
export const useRestrictions = () => useContext(Restrictions);
export function AccountGate({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const userId = session?.user.id;
  const path = useLocation({ select: (l) => l.pathname });
  const enabled =
    isHostedClientAuthMode() &&
    !!userId &&
    !["/sign-in", "/sign-up", "/verify-email", "/auth-error"].includes(path);
  const query = useQuery({
    queryKey: ["account-access", userId],
    queryFn: () => myRestrictions(),
    enabled,
    refetchInterval: 20000,
    refetchOnWindowFocus: "always",
    retry: false,
    gcTime: 0,
  });
  if (!enabled) return children;
  if (query.isPending)
    return (
      <p dir="rtl" role="status" className="p-6">
        در حال بررسی دسترسی…
      </p>
    );
  const suspended = getErrorCode(query.error) === "FORBIDDEN";
  if (query.isError || !allowedPath(path, query.data ?? []))
    return (
      <main
        className="mx-auto mt-16 max-w-lg space-y-4 rounded-xl border border-base-300 p-6 text-center"
        dir="rtl"
      >
        <h1 className="font-bold" role="alert">
          {suspended
            ? "حساب شما غیرفعال شده است."
            : query.isError
              ? "بررسی دسترسی انجام نشد."
              : "دسترسی به این قابلیت برای حساب شما بسته است."}
        </h1>
        {(suspended || !query.isError) && (
          <p className="text-sm">برای فعال‌سازی با مدیر سامانه تماس بگیرید.</p>
        )}
        <div className="flex flex-wrap gap-2 justify-center">
          {!query.isError && (
            <a className="btn btn-primary" href="/">
              بازگشت به داشبورد
            </a>
          )}
          <button className="btn" onClick={() => void query.refetch()}>
            بررسی دوباره
          </button>
          <button className="btn btn-ghost" onClick={signOutAndRedirect}>
            خروج از حساب
          </button>
        </div>
      </main>
    );
  return (
    <Restrictions.Provider value={query.data}>{children}</Restrictions.Provider>
  );
}
