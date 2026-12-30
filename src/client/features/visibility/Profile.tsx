import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BrandPreview, fields, type Proposal } from "./BrandPreview";
import {
  saveVisibility,
  visibilityProposal,
  type visibilityProfile,
} from "@/serverFunctions/visibility";
import {
  ambiguous,
  profileSchema,
  type Profile,
} from "@/shared/visibility/profile";
export type Data = Awaited<ReturnType<typeof visibilityProfile>>;
const split = (s: string) =>
  s
    .split(/\n/)
    .map((x) => x.trim())
    .filter(Boolean);
const lists = new Set([
  "aliases",
  "services",
  "regions",
  "social",
  "pages",
  "competitors",
]);
type Props = {
  data: Data;
  projectId: string;
  approved: boolean;
  account?: string;
  onSaved: () => void;
};
export function ProfileForm(props: Props) {
  const { data, projectId, account } = props;
  const version = data.current?.version ?? 0;
  const proposal = useQuery({
    queryKey: ["brand-proposal", account, projectId, data.host, version],
    queryFn: () => visibilityProposal({ data: { projectId } }),
    enabled: data.manage && !props.approved,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (data.manage && proposal.isFetching)
    return (
      <section
        id="visibility-brand"
        role="status"
        className="rounded-xl border border-base-300 p-4"
      >
        <span className="loading loading-spinner loading-sm align-middle ms-1" />{" "}
        در حال خواندن صفحات عمومی سایت و بررسی اطلاعات برند…
      </section>
    );
  const fresh =
    proposal.data?.version === version && proposal.data?.host === data.host
      ? proposal.data.profile
      : undefined;
  return (
    <Editor
      {...props}
      fresh={props.approved ? undefined : fresh}
      retry={() => void proposal.refetch()}
    />
  );
}
function Editor({
  data,
  approved,
  projectId,
  onSaved,
  fresh,
  retry,
}: Props & { fresh?: Proposal; retry: () => void }) {
  const p = data.current?.profile;
  const [original, setOriginal] = useState(false);
  const base = (!original && fresh) || p;
  const initial: Partial<
    Record<(typeof fields)[number][0], string | string[]>
  > = {
    ...base,
    ...(!base ? { locale: "fa-IR", market: "ایران" } : {}),
    competitors: (p?.competitors ?? data.suggestions)
      .map((x) => (x.name ?? x.domain) + " | " + x.domain)
      .join("\n"),
    pages: base?.pages
      .map((x) =>
        [
          x.url,
          x.topic,
          ...(x.question ? [x.question, "answer" in x ? x.answer : ""] : []),
        ].join(" | "),
      )
      .join("\n"),
  };
  const [dirty, setDirty] = useState(false);
  const [conflict, setConflict] = useState("");
  const [invalid, setInvalid] = useState("");
  const save = useMutation({
    mutationFn: (profile: Profile) =>
      saveVisibility({
        data: { projectId, profile, expected: data.current?.version ?? 0 },
      }),
    onSuccess: () => {
      onSaved();
    },
  });
  return (
    <details
      id="visibility-brand"
      open={!p || !!fresh}
      className="rounded-2xl border border-base-300 bg-base-100 p-4"
    >
      <summary className="cursor-pointer font-bold">
        {fresh && !original
          ? "پیشنهاد خودکار برند · " + fresh.name
          : p
            ? "اطلاعات برند · " + p.name + " · نسخهٔ " + data.current?.version
            : "تأیید اطلاعات برند"}
      </summary>
      {data.manage && !fresh && !approved && (
        <p role="alert">
          برای تکمیل خودکار، محتوای کافی از سایت دریافت نشد.{" "}
          {p && "نسخهٔ تأییدشده حفظ شده است."}{" "}
          <button
            type="button"
            className="btn btn-ghost text-primary"
            onClick={retry}
            disabled={dirty}
          >
            تلاش دوباره
          </button>
        </p>
      )}
      {fresh && p && (
        <div className="flex flex-wrap gap-2 items-center justify-between my-2">
          <p>
            نسخهٔ {data.current?.version} با نام <bdi>{p.name}</bdi> تا تأیید
            نهایی تغییری نمی‌کند.
          </p>
          <button
            className="btn btn-sm btn-outline"
            type="button"
            disabled={dirty || save.isPending}
            onClick={() => {
              setOriginal(!original);
              setInvalid("");
            }}
          >
            {original ? "مشاهدهٔ پیشنهاد سایت" : "مشاهدهٔ نسخهٔ فعلی"}
          </button>
        </div>
      )}
      {base && !dirty && (
        <BrandPreview
          base={base}
          original={original}
          fresh={fresh}
          data={data}
          initial={initial}
        />
      )}
      <form
        key={original ? "saved" : "proposal"}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement)
            e.preventDefault();
        }}
        onChange={() => {
          setDirty(true);
          setConflict("");
          setInvalid("");
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const text = (k: string) => {
            const value = f.get(k);
            return typeof value === "string" ? value.trim() : "";
          };
          const entries = Object.fromEntries(
            fields.map(([k]) => [k, lists.has(k) ? split(text(k)) : text(k)]),
          );
          const result = profileSchema.safeParse({
            ...entries,
            confirmed: true,
            competitors: split(text("competitors")).map((row) => {
              const [name, domain] = row.split("|").map((part) => part.trim());
              return { name, domain };
            }),
            pages: split(text("pages")).map((row) => {
              const [url, topic, question = "", answer = ""] = row
                .split("|")
                .map((part) => part.trim());
              return { url, topic, question, answer };
            }),
          });
          if (!result.success) {
            setInvalid(
              "ورودی نامعتبر · " +
                fields.find(
                  ([k]) => k === result.error.issues[0]?.path[0],
                )?.[1],
            );
            return;
          }
          const warning = ambiguous(result.data)
            .map((x) => x.name)
            .join("، ");
          if (warning && warning !== conflict) {
            setConflict(warning);
            return;
          }
          save.mutate(result.data);
        }}
      >
        <details open={!base || dirty} className="my-3">
          <summary className="cursor-pointer font-semibold text-primary">
            {data.manage ? "ویرایش اطلاعات (اختیاری)" : "جزئیات اطلاعات"}
          </summary>
          <p className="mb-3">
            برای فهرست‌ها هر مورد را در یک سطر بنویسید. سؤال و پاسخ اختیاری‌اند.
          </p>
          <fieldset
            disabled={!data.manage || save.isPending}
            className="grid min-w-0 gap-4 md:grid-cols-2"
          >
            {fields.map(([key, label]) => {
              const v = initial[key];
              return (
                <label
                  key={key}
                  className={
                    "grid min-w-0 gap-1 text-sm " +
                    (["description", "pages"].includes(key)
                      ? "md:col-span-2"
                      : "")
                  }
                >
                  {label}
                  {lists.has(key) || key === "description" ? (
                    <textarea
                      dir="auto"
                      className="textarea min-w-0 w-full"
                      rows={key === "pages" ? 4 : 2}
                      name={key}
                      defaultValue={Array.isArray(v) ? v.join("\n") : (v ?? "")}
                    />
                  ) : (
                    <input
                      className="input min-w-0 w-full"
                      dir={
                        ["about", "contact", "latin", "locale"].includes(key)
                          ? "ltr"
                          : "auto"
                      }
                      name={key}
                      defaultValue={v ?? ""}
                    />
                  )}
                </label>
              );
            })}
          </fieldset>
        </details>
        {data.manage && (!p || dirty || (!original && fresh)) && (
          <div className="flex gap-3 flex-wrap items-center">
            {conflict ? (
              <p role="alert">
                نام مشابه در فهرست رقبا · {conflict} — برای ادامه دوباره تأیید
                کنید.
              </p>
            ) : (
              <p>
                با تأیید شما، اطلاعات عمومی برند در همین پروژه ذخیره می‌شود.
              </p>
            )}
            <button
              type="submit"
              disabled={save.isPending || save.isSuccess}
              className="btn btn-primary"
            >
              {save.isPending ? "در حال ذخیره…" : "تأیید نهایی و ذخیره"}
            </button>
          </div>
        )}
      </form>
      {(invalid || save.isError) && (
        <p role="alert">
          {invalid ||
            "ذخیره نشد. نشانی عمومی همان دامنه و نسخهٔ پروفایل را بررسی و صفحه را تازه کنید."}
        </p>
      )}
    </details>
  );
}
