import { Modal } from "@/client/components/Modal";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { getErrorCode } from "@/client/lib/error-messages";
import { captureClientEvent } from "@/client/lib/posthog";
import { sendTeamInvitation } from "@/serverFunctions/organization";

export function inviteErrorMessage(error: Error) {
  const code = getErrorCode(error);
  if (code === "RATE_LIMITED") {
    return "ظرفیت دعوت امروز تکمیل شده است. فردا دوباره امتحان کنید.";
  }
  if (code === "UPSTREAM_UNAVAILABLE") {
    return "دعوت ثبت شد ولی ایمیل ارسال نشد. از فهرست اعضا دوباره ارسال کنید.";
  }
  return "دعوت‌نامه ارسال نشد.";
}

export function InviteTeammateModal({
  onClose,
  onInvited,
}: {
  onClose: () => void;
  onInvited: () => void;
}) {
  const [email, setEmail] = useState("");

  // Server function (not authClient.inviteMember): it enforces the daily send
  // limits and fails visibly when the invite email doesn't send.
  const inviteMutation = useMutation({
    mutationFn: (inviteeEmail: string) =>
      sendTeamInvitation({ data: { email: inviteeEmail } }),
    onSuccess: () => {
      captureClientEvent("team:invitation_send");
      toast.success("دعوت‌نامه ارسال شد");
      onInvited();
      onClose();
    },
    onError: (error: Error) => {
      toast.error(inviteErrorMessage(error));
      // An email-send failure still creates the pending row — show it.
      onInvited();
    },
  });

  return (
    <Modal
      maxWidth="max-w-md"
      labelledBy="team-invite-title"
      dismissOnBackdrop
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = email.trim();
          if (trimmed) inviteMutation.mutate(trimmed);
        }}
      >
        <h3 id="team-invite-title" className="text-lg font-bold">
          دعوت همکار
        </h3>
        <p className="mt-2 text-sm text-base-content/60">
          همکار شما به همهٔ پروژه‌ها به‌جز امور مالی دسترسی مدیریتی خواهد داشت.
          اعتبار پیوند دعوت ۷ روز است.
        </p>
        <label className="form-control mt-4 w-full">
          <span className="label-text pb-1 text-xs text-base-content/60">
            ایمیل همکار
          </span>
          <input
            type="email"
            className="input min-h-11 input-bordered w-full"
            placeholder="teammate@company.com"
            value={email}
            onChange={(event) => setEmail(event.currentTarget.value)}
            required
            autoFocus
          />
        </label>
        <div className="modal-action">
          <button
            type="button"
            className="btn btn-ghost min-h-11"
            onClick={onClose}
          >
            انصراف
          </button>
          <button
            type="submit"
            className="btn btn-primary min-h-11"
            disabled={inviteMutation.isPending || !email.trim()}
          >
            {inviteMutation.isPending ? "در حال ارسال…" : "ارسال دعوت"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
