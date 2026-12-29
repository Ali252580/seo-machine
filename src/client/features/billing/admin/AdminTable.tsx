export function AdminTable({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-4 overflow-hidden rounded-xl border border-base-300 bg-base-100"
      data-ph-mask
    >
      <h2 className="border-b border-base-300 px-4 py-3 font-semibold">
        {title}
      </h2>
      <div className="overflow-x-auto">
        <table className="table table-sm [&_thead]:bg-base-200/60 [&_th]:whitespace-nowrap [&_th]:py-3 [&_td]:py-3 [&_tbody_tr:hover]:bg-base-200/30">
          {children}
        </table>
      </div>
    </section>
  );
}
export function EmptyRow({
  columns,
  children,
}: {
  columns: number;
  children: string;
}) {
  return (
    <tr>
      <td colSpan={columns} className="text-base-content/60">
        {children}
      </td>
    </tr>
  );
}
