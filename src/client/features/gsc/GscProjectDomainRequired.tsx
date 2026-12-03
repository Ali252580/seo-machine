export function GscProjectDomainRequired({
  projectId,
  canManage,
}: {
  projectId: string;
  canManage: boolean;
}) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-base-content/70">
        برای اتصال سرچ کنسول، ابتدا دامنهٔ همین پروژه را ثبت کنید.
      </p>
      {canManage && (
        <a
          href={`/p/${encodeURIComponent(projectId)}/settings`}
          className="btn btn-outline btn-sm"
        >
          تنظیم دامنهٔ پروژه
        </a>
      )}
    </div>
  );
}
