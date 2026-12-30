import { Building2, Check, Copy } from "lucide-react";
import { useState } from "react";
import type { DirectoryResult } from "@/server/billing/admin-directory";

export function DirectoryIdentity({
  name,
  contact,
  org = false,
  href,
}: {
  name: string;
  contact?: string | null;
  org?: boolean;
  href?: string;
}) {
  const title = name.trim() || (org ? "سازمان بدون نام" : "کاربر بدون نام");
  return (
    <div className="directory-identity">
      <span aria-hidden className={org ? "directory-logo" : "directory-avatar"}>
        {org ? <Building2 size={20} /> : Array.from(title)[0]?.toUpperCase()}
      </span>
      <div className="min-w-0">
        {href ? (
          <a href={href} className="directory-name">
            <bdi>{title}</bdi>
          </a>
        ) : (
          <h2 className="directory-name">
            <bdi>{title}</bdi>
          </h2>
        )}
        {contact ? (
          <bdi dir="ltr" className="directory-contact">
            {contact}
          </bdi>
        ) : org ? (
          <span className="directory-muted">مالک ثبت نشده</span>
        ) : null}
      </div>
    </div>
  );
}

export function StatusLabel({
  user,
}: {
  user: DirectoryResult["users"][number];
}) {
  const blocked = user.blocked.includes("account");
  return (
    <span
      className="directory-status"
      data-state={blocked ? "off" : user.emailVerified ? "on" : "pending"}
    >
      {blocked ? "غیرفعال" : user.emailVerified ? "فعال" : "ایمیل تأییدنشده"}
    </span>
  );
}

export function RecordIdentifier({ id }: { id: string }) {
  const [state, setState] = useState<"idle" | "ok" | "manual">("idle");
  return (
    <div className="directory-identifier">
      <span>شناسه</span>
      <bdi dir="ltr" className="select-all">
        {id}
      </bdi>
      <button
        type="button"
        title="کپی شناسه"
        aria-label="کپی شناسه"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(id);
            setState("ok");
          } catch {
            setState("manual");
          }
        }}
      >
        {state === "ok" ? (
          <Check size={16} aria-hidden />
        ) : (
          <Copy size={16} aria-hidden />
        )}
      </button>
      <span role="status">
        {state === "ok"
          ? "کپی شد"
          : state === "manual"
            ? "شناسه را انتخاب و کپی کنید."
            : ""}
      </span>
    </div>
  );
}
