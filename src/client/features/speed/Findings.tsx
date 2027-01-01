import { IssuePhoto } from "./IssuePhoto";
import { photoUrl } from "@/shared/speed/photo";
import { Plus, ChevronDown } from "lucide-react";
import {
  orderedIssues,
  noEvidence,
  priorityLabels,
  savings,
} from "@/shared/speed/diagnosis";
import { speedHref, type Lab } from "@/shared/speed/model";
import { type View, fa, deviceName, when } from "./format";
import { TaskActions, open } from "./SpeedToday";
type Group = ReturnType<typeof orderedIssues>[number];
function Problem({
  view,
  group,
  lab,
  number,
  focus,
}: {
  view: View;
  group: Group;
  lab: Lab;
  number: number;
  focus?: string;
}) {
  const { r, send, busy } = view;
  const shot = r.current;
  const expanded = group.items.some((f) => f.id === focus);
  return (
    <details
      className="sp-box sp-problem"
      data-rank={group.rank}
      open={expanded}
    >
      <summary>
        <span className="sp-problem-title">
          <span>{fa(number)}</span>
          <strong>{group.place}</strong>
          <span className="sp-what">{group.title}</span>
          {group.items.slice(0, 3).map((f) => {
            const url = photoUrl(lab.url, f);
            return url ? (
              <img
                key={url}
                className="sp-mini"
                width={48}
                height={36}
                alt="پیش‌نمایش تصویر"
                src={url}
                referrerPolicy="no-referrer"
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.hidden = true;
                }}
              />
            ) : null;
          })}
          <small>اولویت {priorityLabels[group.rank]}</small>
        </span>
        <span className="sp-how">روش رفع</span>
        <ChevronDown size={16} aria-hidden />
        {number === 1 && <span className="sp-solve">{group.action}</span>}
      </summary>
      <div className="sp-fix">
        {group.items.some((f) => photoUrl(lab.url, f)) && (
          <div className="sp-photos">
            {group.items.map((f) => {
              const url = photoUrl(lab.url, f);
              return url ? (
                <IssuePhoto key={url} url={url} amount={savings(f)} />
              ) : null;
            })}
          </div>
        )}
        <dl className="sp-proof">
          <div>
            <dt>مشکل</dt>
            <dd>{group.cause}</dd>
          </div>
          <div>
            <dt>روش رفع</dt>
            <dd>
              {group.fix} {group.note}
            </dd>
          </div>
          <div>
            <dt>بررسی نتیجه</dt>
            <dd>{group.check}</dd>
          </div>
        </dl>
        <p className="sp-muted">
          {group.reason} · {when(lab.at)}
        </p>
        {group.items.map((f) => {
          const task = r.actions.find(
            (a) =>
              a.speed.page === r.page?.id &&
              a.speed.device === r.device &&
              a.speed.finding === f.id &&
              open(a),
          );
          return (
            <details className="sp-source" key={f.id} open={focus === f.id}>
              <summary>
                {f.rule === "shift" ? "نشانی عنصر" : "مشخصات فایل"} ·{" "}
                <bdi dir="ltr">
                  {f.rule === "shift"
                    ? f.resource.split(">").at(-1)
                    : f.resource.split("/").at(-1)}
                </bdi>
                <ChevronDown size={16} aria-hidden />
              </summary>
              <strong>
                {f.rule === "shift" ? "نشانی عنصر در صفحه" : "مسیر فایل"}
              </strong>
              <bdi className="sp-file" dir="ltr">
                {f.resource}
              </bdi>
              {savings(f) && <p>کاهش احتمالی {savings(f)}</p>}
              {f.rule === "cache" && <p>{f.proof}</p>}
              <small className="sp-muted">
                شناسهٔ بررسی در گوگل · <bdi>{f.auditKey}</bdi>
              </small>
              {task ? (
                <TaskActions
                  task={task}
                  manage={r.canManage}
                  send={send}
                  busy={busy}
                />
              ) : (
                r.canManage && (
                  <button
                    type="button"
                    className="btn btn-outline btn-primary"
                    disabled={busy}
                    onClick={() =>
                      send({
                        op: "save",
                        proof: [{ shot: shot.id, finding: f.id }],
                        archive:
                          lab.engine === "audit"
                            ? { page: shot.page.id, device: r.device }
                            : undefined,
                      })
                    }
                  >
                    <Plus size={17} aria-hidden /> افزودن به اقدام‌های امروز
                  </button>
                )
              )}
            </details>
          );
        })}
      </div>
    </details>
  );
}
export function Findings({ focus, ...view }: { focus?: string } & View) {
  const { r, projectId, send, busy } = view;
  const shot = r.current,
    lab = shot?.lab;
  if (!lab || !shot) return null;
  const groups = orderedIssues(lab);
  const present = (group: Group, i: number) => (
    <Problem
      view={view}
      key={shot.id + group.items[0].id}
      group={group}
      lab={lab}
      number={i + 1}
      focus={focus}
    />
  );
  const restGroups = groups.slice(1);
  const actions = r.actions.filter(
    (a) => a.speed.page === r.page?.id && a.speed.device === r.device,
  );
  const rest = actions.filter(
    (a) => open(a) && !lab.findings.some((f) => f.id === a.speed.finding),
  );
  return (
    <section
      id="speed-findings"
      tabIndex={-1}
      aria-labelledby="speed-findings-title"
      className="sp-issues scroll-mt-4 focus-visible:outline-primary"
    >
      <header>
        <h3 id="speed-findings-title">
          {groups.length ? "علت کندی و راهکارها" : "نتیجهٔ بررسی صفحه"}
        </h3>
        <div className="sp-page">
          <span>{deviceName(lab.device)}</span>
          <bdi dir="ltr" title={lab.url}>
            {lab.url}
          </bdi>
        </div>
        {r.audit && (
          <a
            className="sp-link"
            href={
              "/p/" +
              projectId +
              "/audit?tab=issues&auditId=" +
              encodeURIComponent(lab.audit ?? r.audit)
            }
          >
            مشاهدهٔ ممیزی
          </a>
        )}
      </header>
      {groups.length ? (
        present(groups[0], 0)
      ) : (
        <p className="sp-box">{noEvidence(lab)}</p>
      )}
      {restGroups.length > 0 && (
        <details
          className="sp-more"
          key={shot.id + focus}
          open={restGroups.some((g) => g.items.some((f) => f.id === focus))}
        >
          <summary>
            سایر مشکلات ({fa(restGroups.length)})
            <ChevronDown size={17} aria-hidden />
          </summary>
          <div className="sp-issues">
            {restGroups.map((group, i) => present(group, i + 1))}
          </div>
        </details>
      )}
      {rest.map((a) => (
        <div key={a.id} className="sp-box">
          <strong>{a.title}</strong>
          <a
            className="sp-link ms-3"
            href={speedHref(
              projectId,
              a.speed.page,
              r.device,
              a.speed.proof[0],
              a.speed.finding,
            )}
          >
            نتیجهٔ اولیه
          </a>
          <TaskActions task={a} manage={r.canManage} send={send} busy={busy} />
        </div>
      ))}
    </section>
  );
}
