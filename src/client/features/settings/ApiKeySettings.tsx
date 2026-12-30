import { Modal } from "@/client/components/Modal";
import { formatPersianDate } from "@/shared/format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PortalMenu } from "@/client/components/PortalMenu";
import { CopyButton } from "@/client/features/ai-mcp/SetupControls";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { captureClientEvent } from "@/client/lib/posthog";
import { authClient } from "@/lib/auth-client";

// Better Auth rejects longer names with INVALID_NAME_LENGTH.
const MAX_KEY_NAME_LENGTH = 32;

export function ApiKeySettings() {
  const queryClient = useQueryClient();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [createdKey, setCreatedKey] = useState<string | null>(null);

  const mcpUrl =
    typeof window === "undefined"
      ? "https://seo-machine-api-lyart.vercel.app/mcp"
      : `${window.location.origin}/mcp`;

  const apiKeysQuery = useQuery({
    queryKey: ["apiKeys"],
    queryFn: async () => {
      const result = await authClient.apiKey.list();
      if (result.error) {
        throw new Error(result.error.message ?? "Failed to load API keys");
      }
      return result.data.apiKeys.map((key) => ({
        id: key.id,
        name: key.name,
        start: key.start,
        createdAt: new Date(key.createdAt),
        lastRequest: key.lastRequest ? new Date(key.lastRequest) : null,
      }));
    },
  });

  const createMutation = useMutation({
    mutationFn: async (keyName: string) => {
      const result = await authClient.apiKey.create({ name: keyName });
      if (result.error || !result.data?.key) {
        throw new Error(result.error?.message ?? "Failed to create the key");
      }
      return result.data.key;
    },
    onSuccess: (key) => {
      setCreatedKey(key);
      setName("");
      captureClientEvent("mcp:api_key_created");
      void queryClient.invalidateQueries({ queryKey: ["apiKeys"] });
    },
    onError: (error) => {
      toast.error(getStandardErrorMessage(error));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async (keyId: string) => {
      const result = await authClient.apiKey.delete({ keyId });
      if (result.error) {
        throw new Error(result.error.message ?? "Failed to revoke the key");
      }
    },
    onSuccess: () => {
      captureClientEvent("mcp:api_key_revoked");
      toast.success("کلید لغو شد");
      void queryClient.invalidateQueries({ queryKey: ["apiKeys"] });
    },
    onError: (error) => {
      toast.error(getStandardErrorMessage(error));
    },
  });

  const apiKeys = apiKeysQuery.data ?? [];

  const closeCreateModal = () => {
    setIsCreateOpen(false);
    setCreatedKey(null);
    setName("");
  };

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-medium text-base-content/50">کلیدهای API</h2>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm">اتصال ابزارهای MCP با کلید API</p>
          <p className="mt-1 text-sm text-base-content/60">
            برای ابزارهایی که ورود با OAuth ندارند، یک کلید اختصاصی بسازید.
          </p>
          <p className="mt-1 text-sm">
            <a
              className="link link-primary"
              href="https://seomachine.ir/docs/mcp"
              target="_blank"
              rel="noreferrer"
            >
              راهنمای اتصال
            </a>
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setIsCreateOpen(true)}
        >
          ساخت کلید API
        </button>
      </div>

      {apiKeysQuery.isError ? (
        <p className="text-sm text-error">دریافت کلیدهای API ممکن نشد.</p>
      ) : apiKeys.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-base-300">
          <table className="account-keys table table-sm">
            <thead>
              <tr>
                <th>نام</th>
                <th>کلید</th>
                <th>تاریخ ساخت</th>
                <th>آخرین استفاده</th>
                <th className="w-10"></th>
              </tr>
            </thead>
            <tbody>
              {apiKeys.map((key) => (
                <tr key={key.id} className="hover">
                  <td className="max-w-[220px] truncate font-medium">
                    {key.name || "کلید بدون نام"}
                  </td>
                  <td
                    dir="ltr"
                    className="font-mono text-xs text-base-content/70"
                    data-ph-mask
                  >
                    {key.start || "oseo_"}…
                  </td>
                  <td className="text-xs text-base-content/70">
                    {formatPersianDate(key.createdAt)}
                  </td>
                  <td className="text-xs text-base-content/70">
                    {key.lastRequest
                      ? formatPersianDate(key.lastRequest)
                      : "استفاده نشده"}
                  </td>
                  <td>
                    <PortalMenu ariaLabel={`عملیات ${key.name || "کلید API"}`}>
                      {(close) => (
                        <li>
                          <button
                            className="text-error"
                            disabled={
                              revokeMutation.isPending &&
                              revokeMutation.variables === key.id
                            }
                            onClick={() => {
                              close();
                              if (
                                window.confirm(
                                  `کلید «${key.name || "کلید بدون نام"}» لغو شود؟ اتصال ابزارهایی که از این کلید استفاده می‌کنند قطع خواهد شد.`,
                                )
                              ) {
                                revokeMutation.mutate(key.id);
                              }
                            }}
                          >
                            <Trash2 className="size-3.5" />
                            لغو کلید
                          </button>
                        </li>
                      )}
                    </PortalMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {isCreateOpen ? (
        <Modal
          maxWidth="max-w-md"
          labelledBy="api-key-title"
          dismissOnBackdrop={!createdKey}
          onClose={
            createdKey || createMutation.isPending
              ? undefined
              : closeCreateModal
          }
        >
          {createdKey ? (
            <>
              <h3 id="api-key-title" className="text-lg font-bold">
                کلید جدید را کپی کنید
              </h3>
              <p className="mt-2 text-sm text-base-content/60">
                این کلید فقط یک بار نمایش داده می‌شود. برای اتصال با هدر{" "}
                <span className="font-mono text-xs">Authorization: Bearer</span>{" "}
                از نشانی <bdi className="font-mono text-xs">{mcpUrl}</bdi>{" "}
                استفاده کنید.
              </p>
              <div className="mt-4 flex items-center gap-2">
                <code
                  className="min-w-0 flex-1 overflow-x-auto rounded bg-base-200 px-2.5 py-2 font-mono text-xs"
                  data-ph-mask
                >
                  {createdKey}
                </code>
                <CopyButton
                  value={createdKey}
                  successMessage="کلید کپی شد"
                  iconOnly
                />
              </div>
              <div className="modal-action">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={closeCreateModal}
                >
                  تمام
                </button>
              </div>
            </>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (name.trim()) createMutation.mutate(name.trim());
              }}
            >
              <h3 id="api-key-title" className="text-lg font-bold">
                ساخت کلید API
              </h3>
              <label className="form-control mt-4 w-full">
                <span className="label-text pb-1 text-xs text-base-content/60">
                  نام کلید
                </span>
                <input
                  className="input input-sm input-bordered w-full"
                  placeholder="دستیار روی لپ‌تاپ"
                  value={name}
                  maxLength={MAX_KEY_NAME_LENGTH}
                  onChange={(event) => setName(event.currentTarget.value)}
                  required
                  autoFocus
                />
              </label>
              <div className="modal-action">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={closeCreateModal}
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={createMutation.isPending || !name.trim()}
                >
                  {createMutation.isPending ? "در حال ساخت…" : "ساخت کلید"}
                </button>
              </div>
            </form>
          )}
        </Modal>
      ) : null}
    </section>
  );
}
