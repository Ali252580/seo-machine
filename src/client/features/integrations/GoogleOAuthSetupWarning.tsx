import { AlertTriangle } from "lucide-react";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";

export function GoogleOAuthSetupWarning({
  integrationName,
  docsUrl,
}: {
  integrationName: string;
  docsUrl: string;
}) {
  return (
    <div className="alert alert-warning items-start text-sm">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-1">
        <p className="font-medium">تنظیمات اتصال گوگل کامل نیست</p>
        <p className="text-base-content/70">
          پیش از اتصال {integrationName}، شناسه و کلید برنامهٔ گوگل را در
          تنظیمات این OpenSEO وارد کنید.
        </p>
        <SafeExternalLink
          url={docsUrl}
          label="راهنمای راه‌اندازی"
          className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
        />
      </div>
    </div>
  );
}
