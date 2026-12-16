import { useLayoutEffect, useRef, type ReactNode } from "react";

export function Modal({
  maxWidth = "max-w-sm",
  fullScreen = false,
  children,
  onClose,
  labelledBy,
  describedBy,
  dismissOnBackdrop = false,
}: {
  maxWidth?: string;
  fullScreen?: boolean;
  children: ReactNode;
  onClose?: () => void;
  labelledBy?: string;
  describedBy?: string;
  dismissOnBackdrop?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-transparent p-0 text-base-content backdrop:bg-black/50"
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose?.();
      }}
    >
      {fullScreen ? (
        <div className="flex h-full min-h-0 flex-col overflow-hidden bg-base-100">
          {children}
        </div>
      ) : (
        <div
          className="flex h-full items-center justify-center p-4"
          onClick={(event) => {
            if (dismissOnBackdrop && event.target === event.currentTarget)
              onClose?.();
          }}
        >
          <div
            className={`card min-h-0 min-w-0 max-h-full w-full border border-base-300 bg-base-100 shadow-xl ${maxWidth}`}
          >
            <div className="card-body min-h-0 gap-4 overflow-y-auto overscroll-contain">
              {children}
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
