import {
  Children,
  createContext,
  isValidElement,
  useContext,
  type ComponentProps,
  type ReactNode,
} from "react";

type Props = { columns: readonly string[]; title: string; children: ReactNode };
const Headers = createContext<readonly string[]>([]);

export function AdminGrid({ columns, title, children }: Props) {
  return (
    <Headers.Provider value={columns}>
      <div className="admin-grid">
        <table aria-label={title} role="table">
          <thead role="rowgroup">
            <tr role="row">
              {columns.map((label) => (
                <th scope="col" role="columnheader" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          {children}
        </table>
      </div>
    </Headers.Provider>
  );
}

// Keep one copy of the fields and controls when a table turns into labelled rows.
export function AdminRow({ children, ...props }: ComponentProps<"tr">) {
  const columns = useContext(Headers);
  return (
    <tr {...props} role="row">
      {Children.toArray(children).map((cell, i) => {
        if (!isValidElement<ComponentProps<"td">>(cell) || cell.type !== "td")
          return cell;
        const { children: content, dir, ...attributes } = cell.props;
        return (
          <td {...attributes} role="cell" key={cell.key ?? i}>
            <span className="admin-field-name" aria-hidden="true">
              {columns[i]}
            </span>
            <div className="admin-value" dir={dir}>
              {content}
            </div>
          </td>
        );
      })}
    </tr>
  );
}

export function AdminTable({
  id,
  title,
  columns,
  children,
}: Props & { id?: string }) {
  return (
    <section id={id} className="admin-table" data-ph-mask="">
      <h2 tabIndex={-1}>{title}</h2>
      <AdminGrid title={title} columns={columns}>
        {children}
      </AdminGrid>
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
