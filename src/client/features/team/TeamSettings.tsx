import { OwnershipOffer } from "./OwnershipOffer";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  InviteTeammateModal,
  inviteErrorMessage,
} from "@/client/features/team/InviteTeammateModal";
import { organizationContextQueryOptions } from "@/client/features/team/organizationQueries";
import { InvitationRow, MemberRow } from "@/client/features/team/TeamTableRows";
import { captureClientEvent } from "@/client/lib/posthog";
import { authClient, useSession } from "@/lib/auth-client";
import { hasOrgPermission } from "@/lib/org-permissions";
import { getTeam, sendTeamInvitation } from "@/serverFunctions/organization";

// The Organization tab of account settings: who has access to the active org.
export function TeamSettings() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const [isInviteOpen, setIsInviteOpen] = useState(false);

  const orgContextQuery = useQuery(organizationContextQueryOptions());

  const teamQuery = useQuery({
    queryKey: ["organization-team", orgContextQuery.data?.organizationId],
    queryFn: () => getTeam(),
    enabled: orgContextQuery.data?.organizationId !== undefined,
  });

  const refreshTeam = () =>
    queryClient.invalidateQueries({
      queryKey: ["organization-team", orgContextQuery.data?.organizationId],
    });

  // Same server call as inviting: for an already-pending address it re-mails
  // the same link with a refreshed expiry.
  const resendMutation = useMutation({
    mutationFn: (email: string) => sendTeamInvitation({ data: { email } }),
    onSuccess: () => {
      captureClientEvent("team:invitation_resend");
      toast.success("دعوت‌نامه دوباره ارسال شد");
      void refreshTeam();
    },
    onError: (error: Error) => {
      toast.error(inviteErrorMessage(error));
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: async (memberId: string) => {
      const result = await authClient.organization.removeMember({
        memberIdOrEmail: memberId,
      });
      if (result.error) {
        throw new Error(result.error.message || "عضو حذف نشد.");
      }
    },
    onSuccess: () => {
      captureClientEvent("team:member_remove");
      toast.success("عضو حذف شد");
      void refreshTeam();
    },
    onError: (error: Error) => {
      toast.error(error.message || "عضو حذف نشد.");
    },
  });

  const cancelInvitationMutation = useMutation({
    mutationFn: async (invitationId: string) => {
      const result = await authClient.organization.cancelInvitation({
        invitationId,
      });
      if (result.error) {
        throw new Error(result.error.message || "دعوت لغو نشد.");
      }
    },
    onSuccess: () => {
      captureClientEvent("team:invitation_cancel");
      toast.success("دعوت لغو شد");
      void refreshTeam();
    },
    onError: (error: Error) => {
      toast.error(error.message || "دعوت لغو نشد.");
    },
  });

  const role = orgContextQuery.data?.role ?? "member";
  const canManageTeam = hasOrgPermission(role, { invitation: ["create"] });
  // billing:manage is the owner-only statement (organization:delete is
  // disabled app-wide, so it would read as a dead capability).
  const isOwner = hasOrgPermission(role, { billing: ["manage"] });

  const members = teamQuery.data?.members ?? [];
  const pendingInvitations = teamQuery.data?.pendingInvitations ?? [];

  if (teamQuery.isError) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-base-content/70">اطلاعات تیم دریافت نشد.</p>
        <button
          type="button"
          className="btn btn-soft btn-sm"
          onClick={() => void teamQuery.refetch()}
        >
          تلاش دوباره
        </button>
      </div>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-base-300 bg-base-100 p-3 sm:p-5">
      <OwnershipOffer
        key={orgContextQuery.data?.organizationId}
        org={orgContextQuery.data?.organizationId}
        name={orgContextQuery.data?.organizationName}
        uid={session?.user?.id}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold">اعضا</h2>
        {canManageTeam ? (
          <button
            type="button"
            className="btn btn-primary min-h-11"
            onClick={() => setIsInviteOpen(true)}
          >
            دعوت همکار
          </button>
        ) : null}
      </div>
      <p className="text-sm text-base-content/60">
        دعوت‌شدگان با نقش مدیر به همهٔ پروژه‌ها دسترسی دارند. امور مالی
        مستثناست.
      </p>

      {teamQuery.isPending ? (
        <div className="flex justify-center py-6">
          <span className="loading loading-spinner loading-md" />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-base-300">
          <p className="bg-base-200/60 p-3 text-sm">
            {members.length.toLocaleString("fa")} عضو ·{" "}
            {pendingInvitations.length.toLocaleString("fa")} دعوت در انتظار
          </p>
          <table className="table table-sm max-md:block max-md:[&_tbody]:block">
            <thead className="max-md:sr-only">
              <tr>
                <th>عضو</th>
                <th>نقش</th>
                <th>وضعیت</th>
                <th className="w-10"></th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <MemberRow
                  key={member.id}
                  member={member}
                  isSelf={member.userId === session?.user?.id}
                  canManageTeam={canManageTeam}
                  isOwner={isOwner}
                  isRemoving={removeMemberMutation.isPending}
                  onRemove={() => removeMemberMutation.mutate(member.id)}
                />
              ))}
              {pendingInvitations.map((invitation) => (
                <InvitationRow
                  key={invitation.id}
                  invitation={invitation}
                  canManageTeam={canManageTeam}
                  isResending={resendMutation.isPending}
                  isCanceling={cancelInvitationMutation.isPending}
                  onResend={() => resendMutation.mutate(invitation.email)}
                  onCancel={() =>
                    cancelInvitationMutation.mutate(invitation.id)
                  }
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isInviteOpen ? (
        <InviteTeammateModal
          onClose={() => setIsInviteOpen(false)}
          onInvited={() => void refreshTeam()}
        />
      ) : null}
    </section>
  );
}
