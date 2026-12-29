import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ownershipOffer, decideOwnership } from "@/serverFunctions/teamAdmin";
export function OwnershipOffer({
  org,
  name,
  uid,
}: {
  org?: string;
  name?: string;
  uid?: string;
}) {
  const [confirm, setConfirm] = useState(false);
  const offer = useQuery({
    queryKey: ["ownership-offer", uid, org],
    queryFn: () => ownershipOffer(),
    enabled: !!org && !!uid,
    gcTime: 0,
    retry: false,
  });
  const request = offer.data;
  const answer = useMutation({
    mutationFn: async (accept: boolean) => {
      if (!request || request.org !== org || request.uid !== uid) return;
      await decideOwnership({
        data: { id: request.id, org: request.org, accept },
      });
      window.location.reload();
    },
  });
  if (!request || request.org !== org || request.uid !== uid) return null;
  return (
    <section className="alert alert-info block space-y-3" dir="rtl">
      <strong>درخواست انتقال مالکیت {name}</strong>
      <p>
        با پذیرش، مدیریت مالی سازمان به شما منتقل می‌شود و مالک قبلی مدیر سازمان
        خواهد شد. مهلت پاسخ تا{" "}
        {new Date(request.expires).toLocaleString("fa-IR")} است.
      </p>
      <button
        className="btn btn-sm"
        disabled={answer.isPending}
        onClick={() => (confirm ? answer.mutate(true) : setConfirm(true))}
      >
        {confirm ? "مالکیت و مسئولیت مالی را می‌پذیرم" : "بررسی و پذیرش"}
      </button>
      <button
        className="btn btn-sm btn-ghost"
        disabled={answer.isPending}
        onClick={() => answer.mutate(false)}
      >
        رد درخواست
      </button>
      {answer.isError && (
        <p role="alert">
          درخواست تغییر کرده یا منقضی شده است. صفحه را تازه کنید.
        </p>
      )}
    </section>
  );
}
