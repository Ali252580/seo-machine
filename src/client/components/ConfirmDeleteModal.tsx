import { LoadingStatus } from "@/client/components/LoadingStatus";
import { Trash2 } from "lucide-react";
import { Modal } from "@/client/components/Modal";

/** Confirm-by-name modal for a delete with no undo. */
export function ConfirmDeleteModal({
  title,
  detail,
  confirmLabel,
  isPending,
  onClose,
  onConfirm,
}: {
  title: string;
  detail: string;
  confirmLabel: string;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      onClose={isPending ? undefined : onClose}
      labelledBy="confirm-delete-title"
      describedBy="confirm-delete-detail"
      maxWidth="max-w-md"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-error/10 text-error">
          <Trash2 size={20} aria-hidden="true" />
        </span>
        <h3
          id="confirm-delete-title"
          className="min-w-0 pt-1 text-lg font-semibold leading-8 [overflow-wrap:anywhere]"
        >
          {title}
        </h3>
      </div>
      <p
        id="confirm-delete-detail"
        className="text-sm leading-7 text-base-content/80"
      >
        {detail}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className="btn btn-outline flex-auto sm:flex-none"
          disabled={isPending}
          onClick={onClose}
        >
          انصراف
        </button>
        <button
          type="button"
          className="btn btn-error flex-auto gap-1 sm:flex-none"
          onClick={onConfirm}
          disabled={isPending}
        >
          {isPending ? (
            <LoadingStatus>در حال حذف…</LoadingStatus>
          ) : (
            confirmLabel
          )}
        </button>
      </div>
    </Modal>
  );
}
