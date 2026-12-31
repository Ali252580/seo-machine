import { useState } from "react";
import { photoName } from "@/shared/speed/photo";
export function IssuePhoto({ url, amount }: { url: string; amount: string }) {
  const [broken, setBroken] = useState(false);
  const name = photoName(url);
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="sp-photo"
      aria-label={"باز کردن تصویر " + name + " در اندازهٔ اصلی"}
      title={name}
    >
      {!broken && (
        <img
          src={url}
          alt={"پیش‌نمایش " + name}
          width={76}
          height={54}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
        />
      )}
      <span>
        <bdi dir="auto">{name}</bdi>
        {amount && <small>کاهش احتمالی {amount}</small>}
        {broken && <small>باز کردن فایل ↗</small>}
      </span>
    </a>
  );
}
