import { formatPersianDate } from "@/shared/format";
import { Send, Trash2 } from "lucide-react";
import { PortalMenu } from "@/client/components/PortalMenu";
import { hasOrgPermission } from "@/lib/org-permissions";

const ROLE_LABELS: Record<string, string> = {
  owner: "مالک",
  admin: "مدیر",
  member: "عضو",
};

function formatRole(role: string) {
  return role
    .split(",")
    .map((name) => ROLE_LABELS[name.trim()] ?? name.trim())
    .join(", ");
}

type Member = {
  id: string;
  userId: string;
  role: string;
  user: { name?: string | null; email: string };
};

type Invitation = {
  id: string;
  email: string;
  role?: string | null;
  expiresAt: Date | string;
};

export function MemberRow({
  member,
  isSelf,
  canManageTeam,
  isOwner,
  isRemoving,
  onRemove,
}: {
  member: Member;
  isSelf: boolean;
  canManageTeam: boolean;
  isOwner: boolean;
  isRemoving: boolean;
  onRemove: () => void;
}) {
  const memberIsOwner = hasOrgPermission(member.role, {
    billing: ["manage"],
  });
  // Owners are protected server-side (only an owner can touch an owner; the
  // last owner can't be removed) — don't render controls that would just 403.
  const canRemove = canManageTeam && !isSelf && (!memberIsOwner || isOwner);

  return (
    <tr className="hover max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:py-2 max-md:[&>td:first-child]:col-span-2 max-md:[&>td:last-child]:col-span-2 max-md:[&_button]:min-h-11">
      <td className="min-w-0 md:max-w-[280px]">
        <p className="truncate font-medium" data-ph-mask>
          {member.user.name || member.user.email}
          {isSelf ? (
            <span className="font-normal text-base-content/75"> (شما)</span>
          ) : null}
        </p>
        <p className="truncate text-xs text-base-content/75" data-ph-mask>
          {member.user.email}
        </p>
      </td>
      <td>
        <span className="badge badge-ghost badge-sm">
          {formatRole(member.role)}
        </span>
      </td>
      <td className="text-xs text-base-content/70">فعال</td>
      <td>
        {canRemove ? (
          <PortalMenu
            ariaLabel={`عملیات عضو ${member.user.email}`}
            menuClassName="w-52"
          >
            {(close) => (
              <li>
                <button
                  className="text-error"
                  disabled={isRemoving}
                  onClick={() => {
                    close();
                    if (
                      window.confirm(
                        `دسترسی ${member.user.email} به این فضای کاری فوراً قطع شود؟`,
                      )
                    ) {
                      onRemove();
                    }
                  }}
                >
                  <Trash2 className="size-3.5" />
                  حذف عضو
                </button>
              </li>
            )}
          </PortalMenu>
        ) : null}
      </td>
    </tr>
  );
}

export function InvitationRow({
  invitation,
  canManageTeam,
  isResending,
  isCanceling,
  onResend,
  onCancel,
}: {
  invitation: Invitation;
  canManageTeam: boolean;
  isResending: boolean;
  isCanceling: boolean;
  onResend: () => void;
  onCancel: () => void;
}) {
  return (
    <tr className="hover max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:py-2 max-md:[&>td:first-child]:col-span-2 max-md:[&>td:last-child]:col-span-2 max-md:[&_button]:min-h-11">
      <td className="min-w-0 md:max-w-[280px]">
        <p className="truncate font-medium" data-ph-mask>
          {invitation.email}
        </p>
      </td>
      <td>
        <span className="badge badge-ghost badge-sm">
          {formatRole(invitation.role ?? "member")}
        </span>
      </td>
      <td className="text-xs text-base-content/70">
        اعتبار دعوت تا {formatPersianDate(invitation.expiresAt)}
      </td>
      <td>
        {canManageTeam ? (
          <PortalMenu
            ariaLabel={`عملیات دعوت ${invitation.email}`}
            menuClassName="w-52"
          >
            {(close) => (
              <>
                <li>
                  <button
                    disabled={isResending}
                    onClick={() => {
                      close();
                      onResend();
                    }}
                  >
                    <Send className="size-3.5" />
                    ارسال دوباره
                  </button>
                </li>
                <li>
                  <button
                    className="text-error"
                    disabled={isCanceling}
                    onClick={() => {
                      close();
                      onCancel();
                    }}
                  >
                    <Trash2 className="size-3.5" />
                    لغو دعوت
                  </button>
                </li>
              </>
            )}
          </PortalMenu>
        ) : null}
      </td>
    </tr>
  );
}
