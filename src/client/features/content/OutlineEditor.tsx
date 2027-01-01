import { outlineItem, type Plan } from "@/shared/editorial";
import type { LiveInput } from "@/shared/liveWriting";
type Rows = Plan["outline"];
export function OutlineEditor({
  rows,
  setRows,
  selected,
}: {
  rows: Rows;
  setRows: (value: Rows) => void;
  selected: LiveInput["sources"];
}) {
  const update = (i: number, edit: Partial<Plan["outline"][number]>) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, ...edit } : r)));
  const move = (i: number, j: number) => {
    if (rows[i]?.locked || !rows[j] || rows[j].locked) return;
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
            <button
              type="button"
              className="btn btn-sm"
              disabled={!i || r.locked}
              onClick={() => update(i, { level: r.level === 2 ? 3 : 2 })}
            >
              H{r.level}
            </button>
            <button
              className="btn btn-sm"
              type="button"
              disabled={
                !i ||
                r.locked ||
                rows[i - 1]?.locked ||
                (i === 1 && r.level === 3)
              }
              onClick={() => move(i, i - 1)}
            >
              بالا
            </button>
            <button
              className="btn btn-sm"
              type="button"
              disabled={
                !rows[i + 1] ||
                r.locked ||
                rows[i + 1]?.locked ||
                (!i && rows[i + 1]?.level === 3)
              }
              onClick={() => move(i, i + 1)}
            >
              پایین
            </button>
            <button
              className="btn btn-sm"
              type="button"
              disabled={r.locked || (!i && rows[1]?.level === 3)}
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
