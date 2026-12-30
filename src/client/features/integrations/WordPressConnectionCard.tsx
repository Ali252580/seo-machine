import { FileText } from "lucide-react";
import { IntegrationConnectionCard } from "./IntegrationConnectionCard";
import { ConnectionDetails } from "./ConnectionDetails";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getWordPressStatus,
  removeWordPressConnection,
  saveWordPressConnection,
} from "@/serverFunctions/wordpress";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";

export function WordPressConnectionCard({ projectId }: { projectId: string }) {
  const projectDomain = useProjectMarket(projectId)?.domain;
  const queryClient = useQueryClient();
  const key = ["wordpress-connection", projectId];
  const status = useQuery({
    queryKey: key,
    queryFn: () => getWordPressStatus({ data: { projectId } }),
  });
  const [siteUrl, setSiteUrl] = useState(
    projectDomain ? `https://${projectDomain}` : "",
  );
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  useEffect(() => {
    if (projectDomain) {
      setSiteUrl((current) => current || `https://${projectDomain}`);
    }
  }, [projectDomain]);
  const save = useMutation({
    mutationFn: () =>
      saveWordPressConnection({
        data: { projectId, siteUrl, username, password },
      }),
    onSuccess: () => {
      setPassword("");
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const remove = useMutation({
    mutationFn: () => removeWordPressConnection({ data: { projectId } }),
    onSuccess: () => {
      setEditing(false);
      setPassword("");
      setUsername("");
      save.reset();
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const connected = status.data?.connection;
  return (
    <IntegrationConnectionCard
      title="وردپرس"
      icon={<FileText className="size-5 text-[#21759b]" aria-hidden />}
      status={
        status.isSuccess
          ? connected
            ? "connected"
            : "disconnected"
          : undefined
      }
    >
      <div className="space-y-4" dir="rtl">
        {status.isLoading && <p>در حال بررسی اتصال…</p>}
        {status.isError && (
          <p role="alert" className="text-error">
            وضعیت اتصال دریافت نشد.
          </p>
        )}
        {connected && (
          <ConnectionDetails
            wordpress
            site={connected.siteUrl}
            account={connected.username}
          />
        )}
        <p className="text-sm text-base-content/65">
          نوشته‌ها در وردپرس فقط به‌صورت پیش‌نویس ذخیره می‌شوند.
        </p>
        {status.data?.canManage && (
          <>
            {connected && !editing ? (
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  className="btn btn-outline btn-sm border-base-300"
                  disabled={remove.isPending}
                  onClick={() => {
                    setSiteUrl(connected.siteUrl);
                    setUsername(connected.username);
                    setPassword("");
                    save.reset();
                    remove.reset();
                    setEditing(true);
                  }}
                >
                  ویرایش اتصال
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm text-error hover:bg-error/10"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate()}
                >
                  {remove.isPending ? "در حال قطع اتصال…" : "قطع اتصال پروژه"}
                </button>
              </div>
            ) : (
              <form
                className="grid gap-3 max-w-lg text-sm"
                onSubmit={(event) => {
                  event.preventDefault();
                  save.mutate();
                }}
              >
                <label className="grid gap-1">
                  نشانی سایت وردپرسی
                  <input
                    dir="ltr"
                    className="input input-bordered w-full"
                    type="url"
                    value={siteUrl}
                    onChange={(event) => setSiteUrl(event.target.value)}
                    placeholder="https://example.com"
                    required
                  />
                </label>
                <label className="grid gap-1">
                  نام کاربری وردپرس
                  <input
                    dir="ltr"
                    className="input input-bordered w-full"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    autoComplete="username"
                    required
                  />
                </label>
                <label className="grid gap-1">
                  رمز برنامهٔ وردپرس
                  <input
                    dir="ltr"
                    className="input input-bordered w-full"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="new-password"
                    required
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="btn btn-sm btn-primary w-fit"
                    disabled={save.isPending}
                  >
                    اتصال و بررسی دسترسی
                  </button>
                  {connected && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      disabled={save.isPending}
                      onClick={() => {
                        setPassword("");
                        save.reset();
                        setEditing(false);
                      }}
                    >
                      انصراف
                    </button>
                  )}
                </div>
              </form>
            )}
            {save.isError && (
              <p role="alert" className="text-error">
                اتصال برقرار نشد. دامنه، نام کاربری و رمز برنامه را بررسی کنید.
              </p>
            )}
            {save.isSuccess && <p role="status">اتصال ذخیره شد.</p>}
            {remove.isError && (
              <p role="alert" className="text-error">
                قطع اتصال انجام نشد.
              </p>
            )}
          </>
        )}
      </div>
    </IntegrationConnectionCard>
  );
}
