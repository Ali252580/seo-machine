/// <reference types="vite/client" />
import {
  ClientOnly,
  HeadContent,
  useLocation,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { QueryClientProvider } from "@tanstack/react-query";
import * as React from "react";
import { mountSpotlight } from "../../web/src/react-bits";
import bitsCss from "../../web/src/react-bits/theme.css?url";
import { DefaultCatchBoundary } from "@/client/components/DefaultCatchBoundary";
import {
  StartupScreen,
  startupScript,
} from "@/client/components/StartupScreen";
import { captureGoogleLinkError } from "@/client/features/integrations/googleLinkError";
import { themePreferenceInitScript } from "@/client/lib/theme";
import {
  identifyAnalyticsUser,
  resetAnalyticsUser,
  startAnalyticsCapture,
  stopAnalyticsCapture,
} from "@/client/lib/posthog";
import { NotFound } from "@/client/components/NotFound";
import appCss from "@/client/styles/app.css?url";
import { AccountGate } from "@/client/features/auth/AccountGate";
import { useSession } from "@/lib/auth-client";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { Toaster } from "sonner";
import { queryClient } from "@/client/tanstack-db";
import { getActiveOrganizationId } from "@/lib/auth-session";

// Capture Google link error params before the router starts — a route loader
// redirect would otherwise replace the URL and lose them. See googleLinkError.ts.
captureGoogleLinkError();

const ExportToSheetsModal = React.lazy(async () => ({
  default: (await import("@/client/components/table/ExportToSheetsModal"))
    .ExportToSheetsModal,
}));

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        title: "SEO Machine",
      },
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      // Disable browser auto-translate (Google Translate) app-wide. It rewrites
      // text nodes into <font> wrappers, which React then can't remove/insert,
      // crashing render with NotFoundError ("removeChild"/"insertBefore"). The
      // product UI is data-dense (keywords, domains, metrics) and not meaningful
      // to machine-translate; the marketing site is a separate app and unaffected.
      {
        name: "google",
        content: "notranslate",
      },
      {
        name: "apple-mobile-web-app-capable",
        content: "yes",
      },
      {
        name: "apple-mobile-web-app-status-bar-style",
        content: "black-translucent",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: bitsCss },
      {
        rel: "apple-touch-icon",
        sizes: "180x180",
        href: "/seo-machine-180.png",
      },
      { rel: "icon", type: "image/svg+xml", href: "/seo-machine-logo.svg" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
    scripts: [],
  }),
  component: AppLayout,
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  shellComponent: RootDocument,
});

function AppLayout() {
  return (
    <AccountGate>
      <Outlet />
    </AccountGate>
  );
}

function PostHogBootstrap() {
  const isHostedMode = isHostedClientAuthMode();
  const { data: session, isPending: isSessionPending } = useSession();
  const userId = session?.user?.id ?? null;
  const optedOut = session?.user?.analyticsOptedOut === true;
  const organizationId = getActiveOrganizationId(session);
  const previousUserIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!isHostedMode || isSessionPending) {
      return;
    }

    if (userId && !optedOut) {
      startAnalyticsCapture();
      identifyAnalyticsUser({ userId, organizationId });
      previousUserIdRef.current = userId;
    } else if (userId && optedOut) {
      stopAnalyticsCapture();
    } else if (previousUserIdRef.current) {
      previousUserIdRef.current = null;
      resetAnalyticsUser();
    }
  }, [isHostedMode, isSessionPending, optedOut, organizationId, userId]);

  return null;
}

function RootDocument({ children }: { children: React.ReactNode }) {
  React.useEffect(mountSpotlight, []);
  const path = useLocation({ select: (l) => l.pathname });
  const isPublic =
    ["/privacy", "/terms-and-conditions"].includes(path) ||
    (isHostedClientAuthMode() && ["/", "/sign-in", "/sign-up"].includes(path));
  const showDevtools =
    import.meta.env.DEV && import.meta.env.VITE_SHOW_DEVTOOLS !== "false";

  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning translate="no">
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: themePreferenceInitScript }}
        />
        <script dangerouslySetInnerHTML={{ __html: startupScript }} />
        <HeadContent />
      </head>
      <body data-bits="app">
        <QueryClientProvider client={queryClient}>
          {isPublic ? (
            children
          ) : (
            <ClientOnly fallback={<StartupScreen />}>{children}</ClientOnly>
          )}
          <ClientOnly>
            <>
              <PostHogBootstrap />
              {!isPublic && (
                <React.Suspense fallback={null}>
                  <ExportToSheetsModal />
                </React.Suspense>
              )}
              <Toaster position="bottom-right" mobileOffset={{ bottom: 100 }} />
              {showDevtools ? (
                <TanStackDevtools
                  config={{ position: "bottom-right" }}
                  eventBusConfig={{ connectToServerBus: true }}
                  plugins={[
                    {
                      name: "TanStack Router",
                      render: <TanStackRouterDevtoolsPanel />,
                      defaultOpen: true,
                    },
                  ]}
                />
              ) : null}
            </>
          </ClientOnly>
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  );
}
