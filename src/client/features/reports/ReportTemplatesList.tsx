import { Copy, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { copyTextToClipboard } from "@/client/lib/clipboard";
import { PortalMenu } from "@/client/components/PortalMenu";
import { formatRelativeTime } from "@/client/lib/relative-time";
import { formatPersianDate } from "@/shared/format";
import type { ReportTemplate } from "@/types/schemas/report-templates";

export function ReportTemplatesList({
  templates,
  onEdit,
  onDelete,
}: {
  templates: ReportTemplate[];
  onEdit: (template: ReportTemplate) => void;
  onDelete: (template: ReportTemplate) => void;
}) {
  if (templates.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-base-300 px-4 py-6 text-sm text-base-content/60">
        هنوز قالبی ندارید. برای گزارش‌های تکراری قالب بسازید.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-base-300 bg-base-100">
      <table className="table table-sm max-md:block max-md:[&_tbody]:block">
        <thead className="max-md:sr-only">
          <tr>
            <th>نام</th>
            <th>توضیحات</th>
            <th>آخرین به‌روزرسانی</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {templates.map((template) => (
            <tr
              key={template.id}
              className="max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:py-2 max-md:[&_td]:wrap-anywhere"
            >
              <td className="font-medium">{template.name}</td>
              <td className="max-md:col-start-1 max-w-[420px] text-base-content/75">
                {template.description}
              </td>
              <td className="max-md:col-start-1 md:whitespace-nowrap text-base-content/75">
                <time
                  dateTime={template.updatedAt}
                  title={formatRelativeTime(template.updatedAt)}
                >
                  {formatPersianDate(template.updatedAt)}
                </time>
              </td>
              <td className="max-md:col-start-2 max-md:row-start-1 max-md:[&_button]:min-h-11 md:w-10 text-end">
                <PortalMenu ariaLabel={`عملیات قالب ${template.name}`}>
                  {(close) => (
                    <>
                      <li>
                        <button
                          onClick={async () => {
                            const copied = await copyTextToClipboard(
                              `گزارش «${template.name}» را برای این پروژه آماده کن.\n\n${template.instructions}`,
                            );
                            close();
                            if (copied)
                              toast.success("دستور نگارش برای گفت‌وگو کپی شد.");
                          }}
                        >
                          <Copy className="size-3.5" /> کپی دستور نگارش
                        </button>
                      </li>
                      <li>
                        <button
                          onClick={() => {
                            close();
                            onEdit(template);
                          }}
                        >
                          <Pencil className="size-3.5" />
                          ویرایش
                        </button>
                      </li>
                      <li>
                        <button
                          className="text-error"
                          onClick={() => {
                            close();
                            onDelete(template);
                          }}
                        >
                          <Trash2 className="size-3.5" />
                          حذف
                        </button>
                      </li>
                    </>
                  )}
                </PortalMenu>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
