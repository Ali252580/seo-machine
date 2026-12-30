import { useRef, useState } from "react";
import { FileSearch, X } from "lucide-react";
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
  const dialog = useRef<HTMLDialogElement>(null);
  const [visited, setVisited] = useState(false);
  const version = data.current?.version ?? 0;
  const proposal = useQuery({
    queryKey: ["brand-proposal", account, projectId, data.host, version],
    queryFn: () => visibilityProposal({ data: { projectId } }),
    enabled: data.manage && !props.approved,
    // Transport failures between the browser and the server are independent
    // of the bounded page retries in the crawler.
    retry: 1,
    retryDelay: 650,
    staleTime: (query) =>
      query.state.data?.source === "recent" ||
      query.state.data?.source === "live"
        ? 2 * 60_000
        : 0,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (!data.current && !data.manage) return null;
  const fresh =
    data.manage &&
    !props.approved &&
    proposal.data?.version === version &&
    proposal.data.host === data.host
      ? proposal.data.profile
      : undefined;
  const review =
    data.manage &&
    !props.approved &&
    (proposal.isFetching || !!fresh || !data.current);
  const pending = proposal.isFetching && !fresh;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-controls="visibility-brand"
        className={
          "btn btn-sm gap-2 " +
          (data.current
            ? "btn-outline border-base-300 bg-base-100 text-primary hover:bg-base-200"
            : "btn-primary")
        }
        onClick={() => {
          setVisited(true);
          dialog.current?.showModal();
        }}
      >
        <FileSearch size={17} aria-hidden="true" />
        {review ? "بررسی پیشنهاد برند" : "اطلاعات برند"}
      </button>
      <dialog
        ref={dialog}
        id="visibility-brand"
        aria-labelledby="brand-dialog-title"
        className="fixed inset-0 m-auto w-[min(94vw,44rem)] max-w-none max-h-[90dvh] rounded-2xl bg-base-100 text-base-content p-0 shadow-xl backdrop:bg-black/40 overscroll-contain overflow-y-auto"
        dir="rtl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-base-300 bg-base-100 px-4 py-2 sm:px-6">
          <h2 id="brand-dialog-title" className="text-base font-bold">
            {review ? "بررسی پیشنهاد برند" : "اطلاعات برند"}
          </h2>
          <button
            type="button"
            aria-label="بستن پنجرهٔ برند"
            className="btn btn-ghost btn-circle btn-sm min-w-11"
            onClick={() => dialog.current?.close()}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        {visited && (
          <div className="p-4 sm:px-6">
            {pending ? (
              <p role="status" className="flex items-center gap-2 py-4">
                <span
                  className="loading loading-spinner loading-sm"
                  aria-hidden="true"
                />
                {proposal.failureCount
                  ? "در حال برقراری دوبارهٔ ارتباط…"
                  : "در حال بررسی صفحات سایت…"}
              </p>
            ) : (
              <>
                {fresh && proposal.data?.source === "fallback" && (
                  <p
                    role="status"
                    className="mb-3 text-sm text-base-content/75"
                  >
                    سایت موقتاً پاسخ نداد. آخرین پیشنهاد موفق از{" "}
                    {new Date(proposal.data.at).toLocaleString("fa-IR")} نمایش
                    داده می‌شود.
                  </p>
                )}
                {fresh && proposal.data?.source === "partial" && (
                  <p
                    role="status"
                    className="mb-3 text-sm text-base-content/75"
                  >
                    بعضی صفحات پاسخ ندادند. پیش از تأیید، فهرست صفحات را بررسی
                    کنید.
                  </p>
                )}
                <Editor
                  {...props}
                  fresh={fresh}
                  onSaved={() => {
                    dialog.current?.close();
                    props.onSaved();
                  }}
                />
              </>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
function Editor({
  data,
  approved,
  projectId,
  onSaved,
  fresh,
}: Props & { fresh?: Proposal }) {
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
    <div className="space-y-4">
      {data.manage && !fresh && !approved && (
        <p role="status">
          {p
            ? "پیشنهاد تازه‌ای از سایت در دسترس نیست. اطلاعات تأییدشدهٔ فعلی نمایش داده می‌شود."
            : "اطلاعات عمومی کافی از سایت دریافت نشد. می‌توانید اطلاعات برند را دستی وارد کنید."}
        </p>
      )}
      {fresh && p && (
        <div className="flex flex-wrap gap-2 items-center justify-between my-2">
          <p>
            {original ? "نسخهٔ فعلی" : "پیشنهاد سایت"} ·{" "}
            <bdi className="font-bold">{base?.name}</bdi>
          </p>
          <button
            className="btn btn-sm btn-outline"
            type="button"
            disabled={dirty || save.isPending}
            onClick={() => {
              setOriginal(!original);
              setConflict("");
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
          <div className="flex gap-3 flex-wrap items-center justify-between border-t border-base-300 pt-4">
            {conflict ? (
              <p role="alert">
                نام مشابه در فهرست رقبا · {conflict} — برای ادامه دوباره تأیید
                کنید.
              </p>
            ) : (
              <p className="text-xs text-base-content/70">
                {p
                  ? "با تأیید، این پیشنهاد جایگزین نسخهٔ فعلی می‌شود."
                  : "اطلاعات فقط در همین پروژه ذخیره می‌شود."}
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
    </div>
  );
}
