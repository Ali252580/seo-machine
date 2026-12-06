import { PortalMenu } from "@/client/components/PortalMenu";
import { Settings, User } from "lucide-react";
import { ThemePreferenceMenuItems } from "@/client/components/ThemePreferenceMenuItems";
import { signOutAndRedirect } from "@/lib/auth-client";

// Account dropdown for the onboarding wizard so a signed-in user can reach
// Settings / theme / sign out from it. Fixed top-right; renders nothing until
// we know the user's email.
export function OnboardingAccountMenu({
  email,
}: {
  email: string | undefined;
}) {
  if (!email) return null;

  const handleSignOut = () => signOutAndRedirect();

  return (
    <div className="fixed top-4 right-4">
      <PortalMenu
        ariaLabel="باز کردن منوی حساب"
        triggerClassName="btn btn-ghost btn-circle"
        triggerContent={<User className="h-5 w-5" />}
        menuClassName="w-56"
      >
        {(close) => (
          <>
            <li className="menu-title max-w-full">
              <span className="truncate text-base-content" data-ph-mask>
                {email}
              </span>
            </li>
            <li>
              <a
                href="/settings"
                onClick={close}
                className="flex items-center gap-2"
              >
                <Settings className="h-4 w-4" />
                تنظیمات
              </a>
            </li>
            <ThemePreferenceMenuItems />
            <li>
              <button type="button" onClick={handleSignOut}>
                خروج از حساب
              </button>
            </li>
          </>
        )}
      </PortalMenu>
    </div>
  );
}
