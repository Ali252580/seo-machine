import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { AuthPageCard, AuthPageShell } from "@/client/features/auth/AuthPage";
import { captureClientEvent } from "@/client/lib/posthog";
import { authClient, signOutAndRedirect, useSession } from "@/lib/auth-client";
import { isHostedClientAuthMode } from "@/lib/auth-mode";

export const Route = createFileRoute("/accept-invitation/$id")({
  beforeLoad: () => {
    if (!isHostedClientAuthMode()) {
      throw notFound();
    }
  },
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        const { platformInvitePreview } =
          await import("@/server/billing/team-preview");
        return platformInvitePreview(request.headers, params.id);
      },
    },
  },
  component: AcceptInvitationPage,
});

function AcceptInvitationPage() {
  const { id } = Route.useParams();
  const { data: session, isPending: isSessionPending } = useSession();

  return (
    <AuthPageShell>
      {isSessionPending ? null : session?.user ? (
        <InvitationCard invitationId={id} userEmail={session.user.email} />
      ) : (
        <SignedOutInvitationCard invitationId={id} />
      )}
    </AuthPageShell>
  );
}

// getInvitation requires a session matching the invited email, so a
// logged-out visitor gets a generic shell — no invitation details are
// exposed pre-auth by design.
function SignedOutInvitationCard({ invitationId }: { invitationId: string }) {
  const redirect = `/accept-invitation/${invitationId}`;

  return (
    <AuthPageCard title="دعوت به فضای کاری">
      <p className="text-sm text-base-content/70">
        با همان ایمیلی وارد شوید که دعوت‌نامهٔ SEO Machine را دریافت کرده است.
      </p>
      <div className="space-y-2">
        <Link
          to="/sign-up"
          search={{ redirect }}
          className="btn btn-soft w-full"
        >
          ساخت حساب
        </Link>
        <Link
          to="/sign-in"
          search={{ redirect }}
          className="btn btn-ghost w-full"
        >
          ورود
        </Link>
      </div>
    </AuthPageCard>
  );
}

function InvitationCard({
  invitationId,
  userEmail,
}: {
  invitationId: string;
  userEmail: string;
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  const invitationQuery = useQuery({
    queryKey: ["invitation", invitationId, userEmail],
    queryFn: async () => {
      const result = await authClient.organization.getInvitation({
        query: { id: invitationId },
      });
      if (result.error) {
        const response = await fetch(
          "/accept-invitation/" + encodeURIComponent(invitationId),
          { method: "POST", cache: "no-store" },
        );
        if (response.ok) {
          const preview: { organizationName: string; inviterEmail: string } =
            await response.json();
          return preview;
        }
        throw new Error(result.error.message || "Invitation not found");
      }
      return result.data;
    },
    retry: false,
  });

  async function handleAccept() {
    setActionError(null);
    setIsSubmitting(true);
    try {
      const accepted = await authClient.organization.acceptInvitation({
        invitationId,
      });
      if (accepted.error) {
        setActionError(
          accepted.error.message || "پذیرش دعوت انجام نشد. دوباره تلاش کنید.",
        );
        setIsSubmitting(false);
        return;
      }

      // Accepting updates the session row but not the session cookie cache;
      // setActive refreshes the cookie so the app opens in the joined org
      // immediately instead of after the cache expires.
      await authClient.organization.setActive({
        organizationId: accepted.data.invitation.organizationId,
      });
      captureClientEvent("team:invitation_accept");
      // Full navigation: every cached query in this tab belongs to the old
      // workspace.
      window.location.assign("/");
    } catch {
      setActionError("پذیرش دعوت انجام نشد. دوباره تلاش کنید.");
      setIsSubmitting(false);
    }
  }

  async function handleDecline() {
    setActionError(null);
    setIsSubmitting(true);
    try {
      const result = await authClient.organization.rejectInvitation({
        invitationId,
      });
      if (result.error) {
        setActionError(
          result.error.message || "رد دعوت انجام نشد. دوباره تلاش کنید.",
        );
        setIsSubmitting(false);
        return;
      }
      captureClientEvent("team:invitation_decline");
      setDeclined(true);
    } catch {
      setActionError("رد دعوت انجام نشد. دوباره تلاش کنید.");
      setIsSubmitting(false);
    }
  }

  if (invitationQuery.isPending) {
    return (
      <AuthPageCard title="در حال بررسی دعوت‌نامه…">
        <div className="flex justify-center py-4">
          <span className="loading loading-spinner loading-md" />
        </div>
      </AuthPageCard>
    );
  }

  if (invitationQuery.isError) {
    return (
      <AuthPageCard title="دعوت‌نامه در دسترس نیست">
        <p className="text-sm text-base-content/70">
          ممکن است دعوت لغو یا منقضی شده باشد یا برای ایمیل دیگری ارسال شده
          باشد. حساب فعلی{" "}
          <span className="font-medium" data-ph-mask>
            {userEmail}
          </span>
          .
        </p>
        <p className="text-sm text-base-content/70">
          با ایمیلی وارد شوید که دعوت‌نامه را دریافت کرده است یا از همکارتان
          بخواهید دوباره دعوت‌نامه بفرستد.
        </p>
        <div className="space-y-2">
          <button
            type="button"
            className="btn btn-soft w-full"
            onClick={() => {
              // Signs out, then lands on sign-in with a redirect back to this
              // invitation (staying signed in would bounce straight back here).
              signOutAndRedirect();
            }}
          >
            ورود با حساب دیگر
          </button>
          <Link to="/" className="btn btn-ghost w-full">
            بازگشت به داشبورد
          </Link>
        </div>
      </AuthPageCard>
    );
  }

  if (declined) {
    return (
      <AuthPageCard title="دعوت رد شد">
        <p className="text-sm text-base-content/70">
          دعوت برای عضویت در{" "}
          <span className="font-medium">
            {invitationQuery.data.organizationName}
          </span>{" "}
          را رد کردید.
        </p>
        <Link to="/" className="btn btn-ghost w-full">
          بازگشت به داشبورد
        </Link>
      </AuthPageCard>
    );
  }

  return (
    <AuthPageCard title="عضویت در فضای کاری">
      <p className="text-sm text-base-content/70">
        <span className="font-medium" data-ph-mask>
          {invitationQuery.data.inviterEmail}
        </span>{" "}
        شما را به عضویت در{" "}
        <span className="font-medium">
          {invitationQuery.data.organizationName}
        </span>{" "}
        دعوت کرده است.
      </p>
      {actionError ? (
        <p role="alert" className="text-sm text-error">
          {actionError}
        </p>
      ) : null}
      <div className="space-y-2">
        <button
          type="button"
          className="btn btn-soft w-full"
          disabled={isSubmitting}
          onClick={() => void handleAccept()}
        >
          {isSubmitting ? "در حال ثبت…" : "پذیرش دعوت"}
        </button>
        <button
          type="button"
          className="btn btn-ghost w-full"
          disabled={isSubmitting}
          onClick={() => void handleDecline()}
        >
          رد دعوت
        </button>
      </div>
    </AuthPageCard>
  );
}
