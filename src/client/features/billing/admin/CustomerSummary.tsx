import { Building2, FolderKanban, UserRound, Wallet } from "lucide-react";
import type { DirectoryResult } from "@/server/billing/admin-directory";
import { staffRoles } from "@/shared/adminActions";
import { date, creditLabel, planLabel } from "./format";

export function CustomerSummary({ data }: { data: DirectoryResult }) {
  const { directory, users, workspaces, range, projects } = data;
  const org = directory.view === "organizations";
  const user = org ? undefined : users[0];
  const subject = user ?? workspaces[0];
  const session = data.sessions[0]?.at;
  const Icon = org ? Building2 : UserRound;
  return (
    <div className="profile-overview">
      <section>
        <h3>
          <Icon size={18} aria-hidden />
          {org ? "اطلاعات سازمان" : "اطلاعات حساب"}
        </h3>
        <dl className="profile-values">
          <div>
            <dt>تاریخ ثبت</dt>
            <dd>{date(subject.createdAt)}</dd>
          </div>
          {user ? (
            <>
              <div>
                <dt>نقش در سامانه</dt>
                <dd>
                  {staffRoles[user.liveRankAdmin ? "owner" : user.staffRole]}
                </dd>
              </div>
              <div>
                <dt>وضعیت حساب</dt>
                <dd>{user.blocked.includes("account") ? "غیرفعال" : "فعال"}</dd>
              </div>
              <div>
                <dt>ایمیل</dt>
                <dd>{user.emailVerified ? "تأییدشده" : "تأییدنشده"}</dd>
              </div>
              <div>
                <dt>آخرین نشست</dt>
                <dd>{session ? date(session) : "ثبت نشده"}</dd>
              </div>
            </>
          ) : (
            <>
              <div>
                <dt>مالک</dt>
                <dd>
                  <bdi>{workspaces[0].ownerEmail ?? "ثبت نشده"}</bdi>
                </dd>
              </div>
              <div>
                <dt>تعداد اعضا</dt>
                <dd>{users.length.toLocaleString("fa-IR")}</dd>
              </div>
            </>
          )}
        </dl>
      </section>
      <section>
        <h3>
          <Wallet size={18} aria-hidden />
          {org ? "مصرف سازمان" : "مصرف شخصی"}
        </h3>
        <dl className="profile-values">
          <div>
            <dt>مبلغ مصرف</dt>
            <dd className="text-lg">
              <bdi dir="rtl">{creditLabel(subject.usageUsd)}</bdi>
            </dd>
          </div>
          <div>
            <dt>از تاریخ</dt>
            <dd>{date(range.from)}</dd>
          </div>
          <div>
            <dt>تا تاریخ</dt>
            <dd>{date(range.to)}</dd>
          </div>
          {user && (
            <div>
              <dt>آخرین مصرف در بازه</dt>
              <dd>{user.lastUsageAt ? date(user.lastUsageAt) : "ثبت نشده"}</dd>
            </div>
          )}
        </dl>
      </section>
      <section>
        <h3>
          <FolderKanban size={18} aria-hidden />
          پروژه‌ها و موجودی
        </h3>
        <dl className="profile-values">
          <div>
            <dt>پروژه‌های فعال</dt>
            <dd>
              {projects
                .filter((p) => !p.archivedAt)
                .length.toLocaleString("fa-IR")}
            </dd>
          </div>
        </dl>
        {!workspaces.length && (
          <p className="directory-muted">عضویتی در سازمان‌ها ثبت نشده است.</p>
        )}
        {workspaces.map((w) => (
          <div key={w.id}>
            {!org && (
              <a
                className="text-primary font-semibold underline underline-offset-4 inline-flex items-center min-h-11"
                href={"/admin/organizations/" + encodeURIComponent(w.id)}
              >
                <bdi>{w.name}</bdi>
              </a>
            )}
            <dl className="profile-values">
              <div>
                <dt>موجودی اکانت</dt>
                <dd>
                  <bdi dir="rtl">
                    {creditLabel(w.balanceUsd, w.walletExists)}
                  </bdi>
                </dd>
              </div>
              <div>
                <dt>روش پرداخت</dt>
                <dd>{planLabel(w.plan)}</dd>
              </div>
            </dl>
          </div>
        ))}
      </section>
    </div>
  );
}
