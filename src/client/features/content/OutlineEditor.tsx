import {
  headingLevels,
  validHierarchy,
  outlineItem,
  type Plan,
} from "@/shared/editorial";
import type { LiveInput } from "@/shared/liveWriting";
type Rows = Plan["outline"];
export function OutlineEditor({
  rows,
  budget,
  setRows,
  selected,
}: {
  rows: Rows;
  budget?: Record<string, number>;
  setRows: (value: Rows) => void;
  selected: LiveInput["sources"];
}) {
  const update = (i: number, edit: Partial<Plan["outline"][number]>) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, ...edit } : r)));
  const canMove = (i: number, j: number) => {
    if (!rows[j] || rows[i]?.locked || rows[j]?.locked) return false;
    const list = rows.slice();
    [list[i], list[j]] = [list[j], list[i]];
    return validHierarchy(list);
  };
  const move = (i: number, j: number) => {
    if (!canMove(i, j)) return;
    const list = rows.slice();
    [list[i], list[j]] = [list[j], list[i]];
    setRows(list);
  };
  return (
    <>
      {" "}
      {rows.map((r, i) => (
        <div
          key={r.id}
          className="rounded-lg border border-base-300 p-2 space-y-2"
        >
          {budget?.[r.id] !== undefined && (
            <p className="text-xs text-base-content/75">
              حدود {budget[r.id].toLocaleString("fa-IR")} واژه
            </p>
          )}
          <input
            className="input w-full"
            dir="auto"
            aria-label={"تیتر " + (i + 1)}
            readOnly={r.locked}
            value={r.heading}
            onChange={(ev) => update(i, { heading: ev.target.value })}
          />
          <details>
            <summary className="cursor-pointer">
              هدف و شواهد · {r.claimIds.join("، ") || "بدون ارجاع"}
            </summary>
            <input
              className="input w-full"
              aria-label="هدف بخش"
              disabled={r.locked}
              value={r.goal}
              onChange={(ev) => update(i, { goal: ev.target.value })}
            />
            <select
              className="select w-full"
              aria-label="قالب بخش"
              disabled={r.locked}
              value={r.format}
              onChange={(ev) =>
                update(i, {
                  format: outlineItem.shape.format.parse(ev.target.value),
                })
              }
            >
              <option value="paragraph">متن</option>
              <option value="table">جدول</option>
              <option value="steps">مراحل</option>
              <option value="checklist">فهرست</option>
            </select>
            {selected.map((s, j) => {
              const id = "c" + (j + 1);
              return (
                <label className="block" key={s.url}>
                  <input
                    type="checkbox"
                    disabled={r.locked}
                    checked={r.claimIds.includes(id)}
                    onChange={(ev) =>
                      update(i, {
                        claimIds: ev.target.checked
                          ? [...r.claimIds, id]
                          : r.claimIds.filter((x) => x !== id),
                      })
                    }
                  />{" "}
                  {id} · {s.title}
                </label>
              );
            })}
          </details>
          <div className="flex flex-wrap gap-1">
            <select
              aria-label={"سطح تیتر " + (i + 1)}
              dir="ltr"
              className="select select-sm w-20"
              value={r.level}
              disabled={r.locked || !i}
              onChange={(ev) =>
                update(i, {
                  level: outlineItem.shape.level.parse(Number(ev.target.value)),
                })
              }
            >
              {headingLevels.map((level) => (
                <option
                  key={level}
                  value={level}
                  disabled={
                    !validHierarchy(
                      rows.map((row, j) => (j === i ? { level } : row)),
                    )
                  }
                >
                  H{level}
                </option>
              ))}
            </select>
            <button
              className="btn btn-sm"
              type="button"
              disabled={!canMove(i, i - 1)}
              onClick={() => move(i, i - 1)}
            >
              بالا
            </button>
            <button
              className="btn btn-sm"
              type="button"
              disabled={!canMove(i, i + 1)}
              onClick={() => move(i, i + 1)}
            >
              پایین
            </button>
            <button
              className="btn btn-sm"
              type="button"
              disabled={
                r.locked || !validHierarchy(rows.filter((v) => v !== r))
              }
              onClick={() => setRows(rows.filter((v) => v !== r))}
            >
              حذف
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => update(i, { locked: !r.locked })}
            >
              {r.locked ? "بازکردن قفل" : "قفل"}
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        className="btn btn-sm"
        disabled={rows.length >= 14}
        onClick={() => {
          let n = 2;
          while (rows.some((r) => r.id === "B" + n)) n++;
          setRows([
            ...rows,
            {
              id: "B" + n,
              heading: "",
              level: 2,
              format: "paragraph",
              goal: "",
              claimIds: [],
              locked: false,
            },
          ]);
        }}
      >
        افزودن بخش
      </button>
    </>
  );
}
