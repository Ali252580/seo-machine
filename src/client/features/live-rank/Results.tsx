import { PageName } from "@/client/components/table/PageName";
import { reverse } from "remeda";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AppDataTable,
  useAppTable,
} from "@/client/components/table/AppDataTable";
import {
  DeviceRankCell,
  DeviceUrlCell,
} from "../rank-tracking/RankTrackingTableParts";
import { SortableHeader } from "../rank-tracking/RankTrackingColumns";
import { RankTrendChart } from "../rank-tracking/RankTrackingTrendChart";
import { Modal } from "@/client/components/Modal";
import type { ComparePeriod } from "@/types/schemas/rank-tracking";
import { useState } from "react";
import { Download, History, Search } from "lucide-react";
import { sameDay, exportRows } from "./export";
import {
  type Run,
  type Target,
  type Snapshot,
  comparable,
  scope,
  delta,
} from "@/shared/liveRank";
import { devices, num } from "./Forms";
const stamp = (time: string | number) =>
  new Date(time).toLocaleString("fa-IR", {
    dateStyle: "short",
    timeStyle: "medium",
  });
const modes = {
  domain: "دامنه",
  subdomains: "دامنه و زیردامنه",
  exact: "نشانی دقیق",
};
function status(x: Snapshot) {
  if (x.rank) return "رتبهٔ " + num(x.rank);
  return "در " + num(x.count) + " نتیجه یافت نشد";
}
function Evidence({ run }: { run: Run }) {
  const s = run.snapshot;
  if (!s) return null;
  return (
    <div className="space-y-2 py-3 border-t border-base-300">
      <div className="flex flex-wrap gap-2">
        <strong>{status(s)}</strong>
        <span>
          · {num(s.count)} از {num(run.target.depth)} ·{" "}
          {s.complete ? "کامل" : "ناقص"}
        </span>
        <time dateTime={s.observedAt}>{stamp(s.observedAt)}</time>
      </div>
      <p>
        مرورگر سرور ایران · {s.country}، {s.city} · {devices[s.device]} · موقعیت
        هدف‌گذاری‌شده، تأیید جغرافیایی نشده
      </p>
      {(s.city !== run.target.city ||
        s.country !== run.target.country ||
        s.device !== run.target.device) && (
        <p className="text-warning">شرایط مشاهده با هدف متفاوت بود.</p>
      )}
      {s.hits.map((hit) => (
        <a
          key={hit.position}
          dir="ltr"
          href={hit.url}
          target="_blank"
          rel="noreferrer"
          className="block truncate link link-primary"
          title={hit.url}
        >
          {num(hit.position)} · <PageName url={hit.url} />
        </a>
      ))}
    </div>
  );
}
function RankTable({
  groups,
  period,
  start,
}: {
  groups: Map<string, Run[]>;
  period: ComparePeriod;
  start?: (t: Target) => void;
}) {
  const [show, open] = useState<Run[]>();
  const data = Array.from(groups.values(), (group) => {
    const r = group[0],
      x = r.snapshot!,
      t = r.target;
    const prev = group.slice(1).find((p) => comparable(r, p));
    const periodRow = group.slice(1).find((p) => sameDay(r, p, period));
    const d = delta(r, periodRow);
    const result = {
      position: x.rank,
      previousPosition: d === null ? null : (periodRow?.snapshot?.rank ?? null),
      rankingUrl: x.url,
      checkedAt: x.observedAt,
      serpFeatures: [],
    };
    return { group, r, x, t, prev, d, result };
  });
  const columns: ColumnDef<(typeof data)[number]>[] = [
    {
      id: "keyword",
      accessorFn: (a) => a.t.query,
      header: ({ column }) => (
        <SortableHeader column={column} label="کلمه کلیدی" id="keyword" />
      ),
      cell: ({ row }) => (
        <button
          className="text-sm font-medium hover:text-primary text-start max-w-56 break-words"
          onClick={() => open(row.original.group)}
        >
          {row.original.t.query}
        </button>
      ),
    },
    {
      id: "rank",
      accessorFn: (a) => a.x.rank ?? undefined,
      sortUndefined: "last",
      header: ({ column }) => (
        <SortableHeader column={column} label="رتبه" id="mobilePosition" />
      ),
      cell: ({ row }) =>
        row.original.x.rank ? (
          <DeviceRankCell result={row.original.result} />
        ) : (
          <span className="text-xs text-base-content/60">
            {status(row.original.x)}
          </span>
        ),
    },
    {
      id: "prev",
      header: "قبلی",
      cell: ({ row }) => row.original.prev?.snapshot?.rank ?? "—",
    },
    {
      id: "delta",
      header: "تغییر دوره",
      cell: ({ row }) => {
        const d = row.original.d;
        return d === null
          ? "—"
          : d === 0
            ? "۰"
            : (d > 0 ? "↑ " : "↓ ") + num(Math.abs(d));
      },
    },
    {
      id: "url",
      header: "نشانی",
      cell: ({ row }) => (
        <DeviceUrlCell
          domain={row.original.t.target}
          result={row.original.result}
        />
      ),
    },
    {
      id: "coverage",
      header: "پوشش و زمان",
      cell: ({ row }) => {
        const { t, x } = row.original;
        return (
          <div className="text-xs whitespace-nowrap">
            <span
              className={
                "badge badge-sm " +
                (x.complete ? "badge-success" : "badge-warning")
              }
            >
              {x.complete ? "کامل" : "بررسی ناقص"} · {num(x.count)} از{" "}
              {num(t.depth)}
            </span>
            <p>
              {devices[x.device]} · {x.city} · سرور ایران
            </p>
            {stamp(x.observedAt)}
          </div>
        );
      },
    },
    {
      id: "actions",
      header: "عملیات",
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <button
            className="btn btn-ghost btn-xs"
            title="تاریخچه و شواهد"
            aria-label={"تاریخچه " + row.original.t.query}
            onClick={() => open(row.original.group)}
          >
            <History size={15} />
          </button>
          {start && (
            <button
              className="btn btn-sm btn-outline btn-primary whitespace-nowrap"
              onClick={() => start(row.original.t)}
            >
              بررسی زنده
            </button>
          )}
        </div>
      ),
    },
  ];
  const table = useAppTable({
    data,
    columns,
    withSorting: true,
    getRowId: (a) => a.r.id,
    autoResetPageIndex: false,
  });
  const chart = show
    ? reverse(show.filter((p) => comparable(show[0], p))).map((p) => ({
        checkedAt: Date.parse(p.snapshot!.observedAt),
        rank: p.snapshot!.rank,
      }))
    : [];
  return (
    <>
      <AppDataTable table={table} getCellClassName={() => "align-top"} />
      {show && (
        <Modal
          maxWidth="max-w-3xl"
          onClose={() => open(undefined)}
          labelledBy="live-evidence"
        >
          <div className="flex items-center justify-between">
            <h3 id="live-evidence" className="text-lg font-semibold">
              تاریخچه و شواهد · {show[0].target.query}
            </h3>
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => open(undefined)}
            >
              بستن
            </button>
          </div>
          <p className="truncate">
            {modes[show[0].target.mode]} · <bdi>{show[0].target.target}</bdi>
          </p>
          {chart.length > 1 && (
            <RankTrendChart
              data={chart}
              series={[
                {
                  dataKey: "rank",
                  name: show[0].target.query,
                  color: "#2563eb",
                },
              ]}
              serpDepth={show[0].target.depth}
              renderTooltip={(time, entries) => (
                <div className="bg-base-100 p-2 rounded-md border border-base-300">
                  {stamp(time)} · {entries[0]?.value ?? "—"}
                </div>
              )}
            />
          )}
          {show.map((item) => (
            <Evidence key={item.id} run={item} />
          ))}
        </Modal>
      )}
    </>
  );
}
export function Results({
  period,
  runs,
  start,
}: {
  period: ComparePeriod;
  runs: Run[];
  start?: (t: Target) => void;
}) {
  const [search, setSearch] = useState("");
  const groups = new Map<string, Run[]>();
  const selected = runs.filter(
    (r) => r.snapshot && r.target.query.includes(search),
  );
  for (const run of selected) {
    const k = scope(run.target);
    const group = groups.get(k) ?? [];
    group.push(run);
    groups.set(k, group);
  }
  return (
    <section className="space-y-3">
      <div className="flex gap-2 flex-wrap items-center">
        <h2 className="font-bold me-auto">تاریخچهٔ شخصی</h2>
        <label className="input input-sm w-44">
          <Search size={15} />
          <input
            aria-label="جست‌وجوی عبارت"
            placeholder="جست‌وجوی عبارت"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button
          className="btn btn-sm"
          disabled={!selected.length}
          onClick={() => exportRows(selected, period)}
        >
          <Download size={15} />
          CSV
        </button>
      </div>
      {!groups.size && (
        <div className="rounded-2xl border border-dashed border-base-300 p-7 text-center text-sm">
          {search
            ? "عبارتی پیدا نشد."
            : "پس از اولین پاسخ معتبر سرور، رتبه و لینک اینجا نمایش داده می‌شوند."}
        </div>
      )}
      {!!groups.size && (
        <RankTable groups={groups} period={period} start={start} />
      )}
      <p className="text-xs opacity-70 leading-6">
        تغییر رتبه فقط برای دو مشاهدهٔ کامل در شرایط یکسان محاسبه می‌شود. از
        فهرست ورودی فقط لینک‌های منطبق نگهداری می‌شوند.
      </p>
    </section>
  );
}
