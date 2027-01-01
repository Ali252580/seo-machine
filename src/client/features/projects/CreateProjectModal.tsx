import { useProjectFields } from "./projectFields";
import { brainSetupNotice } from "@/shared/brainSetup";
import * as React from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Modal } from "@/client/components/Modal";
import {
  getErrorCode,
  getStandardErrorMessage,
} from "@/client/lib/error-messages";
import { setLastProjectId } from "@/client/lib/active-project";
import { getLanguageCode } from "@/client/features/keywords/locations";
import { ProjectMarketFields } from "@/client/features/projects/ProjectMarketFields";
import { createProject } from "@/serverFunctions/projects";
import { initializeProjectContext } from "@/serverFunctions/projectContext";
import { IRAN_LOCATION_CODE } from "@/shared/keyword-locations";

export function CreateProjectModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = React.useState("");
  const [domain, setDomain] = React.useState("");
  const fields = useProjectFields(name, domain);
  const [market, setMarket] = React.useState({
    locationCode: IRAN_LOCATION_CODE,
    languageCode: getLanguageCode(IRAN_LOCATION_CODE),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createProject({
        data: {
          name: name.trim(),
          domain: domain.trim() || undefined,
          ...market,
        },
      }),
    onSuccess: async (created) => {
      if (created.domain) {
        // Best-effort setup: a blocked website must not prevent project creation.
        void initializeProjectContext({
          data: { projectId: created.id },
        }).catch(() => {
          // The context page offers a retry when the website cannot be read.
        });
      }
      setLastProjectId(created.id);
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      await queryClient.invalidateQueries({
        queryKey: ["dashboardActivation"],
      });
      onClose();
      toast.success("پروژه ساخته شد");
      // Continue setup through the new project’s dashboard.
      void navigate({
        to: "/p/$projectId",
        params: { projectId: created.id },
      });
    },
    onError: (error) =>
      toast.error(
        getErrorCode(error) === "CONFLICT"
          ? "پروژهٔ پیش‌فرض از قبل وجود دارد. نام دیگری انتخاب کنید یا دامنه وارد کنید."
          : getStandardErrorMessage(error, "ساخت پروژه ناموفق بود"),
      ),
  });

  const isPending = createMutation.isPending;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    if (!fields.validate(event.currentTarget)) return;
    createMutation.mutate();
  };

  return (
    <Modal
      maxWidth="max-w-md"
      onClose={isPending ? undefined : onClose}
      labelledBy="create-project-title"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <h2 id="create-project-title" className="text-lg font-semibold">
          پروژهٔ جدید
        </h2>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">نام</span>
          <input
            type="text"
            name="name"
            aria-invalid={fields.problem?.field === "name"}
            aria-describedby={
              fields.problem?.field === "name" ? fields.id : undefined
            }
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="مثلاً فروشگاه بهار"
            maxLength={120}
            autoFocus
            className="input input-bordered w-full"
          />
        </label>
        {fields.problem?.field === "name" && (
          <p role="alert" id={fields.id} className="text-sm text-error">
            {fields.problem.message}
          </p>
        )}

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">
            دامنه <span className="text-base-content/50">(اختیاری)</span>
          </span>
          <input
            type="text"
            name="domain"
            aria-invalid={fields.problem?.field === "domain"}
            aria-describedby={
              fields.problem?.field === "domain" ? fields.id : undefined
            }
            value={domain}
            onChange={(event) => setDomain(event.target.value)}
            placeholder="example.com"
            dir="ltr"
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={255}
            className="input input-bordered w-full"
          />
        </label>
        {fields.problem?.field === "domain" && (
          <p role="alert" id={fields.id} className="text-sm text-error">
            {fields.problem.message}
          </p>
        )}

        {domain.trim() && (
          <p className="text-xs text-base-content/70">{brainSetupNotice}</p>
        )}
        <div className="flex flex-col gap-1.5">
          <ProjectMarketFields value={market} onChange={setMarket} />
          <span className="text-xs text-base-content/50">
            کشور و زبان پیش‌فرض تحقیق کلمات و تحلیل دامنه را بعداً هم می‌توانید
            تغییر دهید.
          </span>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="btn btn-ghost btn-sm min-h-11"
            onClick={onClose}
            disabled={isPending}
          >
            انصراف
          </button>
          <button
            type="submit"
            className="btn btn-primary btn-sm min-h-11"
            disabled={isPending}
          >
            {isPending ? "در حال ساخت…" : "ساخت پروژه"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
