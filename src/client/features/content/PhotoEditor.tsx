import {
  getErrorCode,
  getStandardErrorMessage,
} from "@/client/lib/error-messages";
import type { ArticleImage } from "./articleMedia";
import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  generateArticleImage,
  uploadReviewedArticleImage,
} from "@/serverFunctions/articleImage";

function imageError(error: unknown) {
  switch (getErrorCode(error)) {
    case "INSUFFICIENT_CREDITS":
      return "اعتبار پکیج کافی نیست. حساب را شارژ کنید یا تصویر خودتان را انتخاب کنید.";
    case "IMAGE_PROVIDER_CONFIG":
    case "IMAGE_PROMPT_REJECTED":
      return getStandardErrorMessage(error);
    case "RATE_LIMITED":
      return "تعداد درخواست‌ها زیاد است. چند دقیقهٔ دیگر دوباره امتحان کنید.";
    case "VALIDATION_ERROR":
      return "طول توصیف و متن جایگزین را بررسی کنید.";
    case "UPSTREAM_UNAVAILABLE":
      return "مدل‌های در دسترس تصویر قابل استفاده‌ای برنگرداندند. بعداً دوباره تلاش کنید یا فایل تصویر را انتخاب کنید.";
    default:
      return "ساخت تصویر کامل نشد. دوباره تلاش کنید یا تصویر خودتان را انتخاب کنید.";
  }
}

export function PhotoEditor({
  projectId,
  brief,
  canUpload,
  image,
  onImage: apply,
  filename,
  onBusy,
}: {
  projectId: string;
  brief: string;
  canUpload: boolean;
  image: ArticleImage | null;
  onImage: (image: ArticleImage | null) => void;
  filename: string;
  onBusy: (busy: boolean) => void;
}) {
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  function onImage(next: ArticleImage | null) {
    if (live.current) apply(next);
  }
  const [edited, setEdited] = useState<string>();
  const prompt = edited ?? brief;
  const [fileError, setFileError] = useState("");
  const invalidPrompt = prompt.trim().length < 20;
  const generate = useMutation({
    retry: false,
    mutationFn: () =>
      generateArticleImage({ data: { projectId, prompt: prompt.trim() } }),
    onSuccess: (result) =>
      onImage({
        id: result.id,
        url: result.url,
        preview: result.preview,
        mediaType: result.mediaType ?? "image/jpeg",
        alt: "",
      }),
  });
  const upload = useMutation({
    mutationFn: () =>
      uploadReviewedArticleImage({
        data: {
          projectId,
          image: image?.preview ?? "",
          altText: image?.alt.trim() ?? "",
        },
      }),
    onSuccess: (media) => {
      if (image) onImage({ ...image, ...media, preview: media.url });
    },
  });
  const [reading, setReading] = useState(false);
  useEffect(() => {
    onBusy(reading || generate.isPending || upload.isPending);
    return () => onBusy(false);
  }, [reading, generate.isPending, upload.isPending, onBusy]);
  async function selectImage(file: File) {
    generate.reset();
    setFileError("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      !file.size ||
      file.size > 2_000_000
    ) {
      setFileError("فایل JPG، PNG یا WebP تا ۲ مگابایت انتخاب کنید.");
      return;
    }
    try {
      setReading(true);
      const reader = new FileReader();
      const preview = await new Promise<string>((resolve, reject) => {
        reader.addEventListener(
          "load",
          () =>
            typeof reader.result === "string"
              ? resolve(reader.result)
              : reject(new Error("Missing image data")),
          {
            once: true,
          },
        );
        reader.addEventListener("error", reject, { once: true });
        reader.readAsDataURL(file);
      });
      const test = new Image();
      test.src = preview;
      await test.decode();
      onImage({ id: 0, url: "", preview, mediaType: file.type, alt: "" });
    } catch {
      setFileError("فایل تصویر خوانده نشد. فایل دیگری انتخاب کنید.");
    } finally {
      setReading(false);
    }
  }

  return (
    <fieldset disabled={reading} className="min-w-0 space-y-3">
      <label className="grid gap-1 text-sm">
        توصیف پیشنهادی بر اساس متن
        <textarea
          className="textarea textarea-bordered min-h-32 w-full"
          maxLength={1200}
          value={prompt}
          onChange={(event) => setEdited(event.target.value)}
        />
      </label>
      {edited !== undefined && (
        <button
          className="link text-sm"
          type="button"
          onClick={() => setEdited(undefined)}
        >
          بازسازی توصیف از متن فعلی
        </button>
      )}
      {invalidPrompt && (
        <p role="alert" className="text-error text-sm">
          حداقل ۲۰ حرف بنویسید.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-outline"
          disabled={
            reading || generate.isPending || upload.isPending || invalidPrompt
          }
          onClick={() => {
            setFileError("");
            generate.mutate();
          }}
        >
          {generate.isPending
            ? "در حال ساخت تصویر…"
            : "ساخت تصویر با اعتبار پکیج"}
        </button>
        <label className="btn btn-outline focus-within:outline-2">
          انتخاب تصویر از دستگاه
          <input
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp"
            disabled={reading || generate.isPending || upload.isPending}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void selectImage(file);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      {fileError && (
        <p role="alert" className="text-error text-sm">
          {fileError}
        </p>
      )}
      {generate.data && generate.data.attempts > 1 && image && (
        <p role="status" className="text-sm">
          تصویر با مدل جایگزین ساخته شد.
        </p>
      )}
      {generate.isError && (
        <p role="alert" className="text-error text-sm">
          {imageError(generate.error)}
        </p>
      )}
      {upload.isError && (
        <p role="alert" className="text-error text-sm">
          بارگذاری تصویر انجام نشد. اتصال وردپرس و دسترسی رسانه را بررسی کنید.
        </p>
      )}
      {image && (
        <div className="space-y-2">
          <img
            src={image.preview}
            alt={image.alt}
            className="max-h-72 rounded-lg object-contain"
          />
          <label className="grid gap-1 text-sm">
            متن جایگزین · آنچه در عکس دیده می‌شود
            <input
              className="input input-bordered w-full"
              disabled={!!image.url || upload.isPending}
              maxLength={250}
              value={image.alt}
              onChange={(e) => onImage({ ...image, alt: e.target.value })}
              placeholder="سوژه و جزئیات مرتبط را در یک جمله توصیف کنید"
            />
          </label>
          {!image.url && image.alt.trim().length < 5 && (
            <p className="text-xs">
              برای بارگذاری، دست‌کم ۵ حرف دربارهٔ خود تصویر بنویسید.
            </p>
          )}
          <div className="flex flex-wrap gap-3 text-sm">
            <a
              className="link"
              href={image.preview}
              download={`${filename}.${image.mediaType.split("/")[1] || "jpg"}`}
            >
              دریافت تصویر
            </a>
            {image.url && (
              <span>
                در رسانهٔ وردپرس ذخیره شد و در خروجی JSON قرار می‌گیرد.
              </span>
            )}
            {!image.url && (
              <button
                type="button"
                className="btn btn-sm btn-outline"
                disabled={
                  upload.isPending ||
                  generate.isPending ||
                  !canUpload ||
                  image.alt.trim().length < 5
                }
                onClick={() => upload.mutate()}
              >
                {upload.isPending
                  ? "در حال بارگذاری…"
                  : "پس از بازبینی، ذخیره در رسانهٔ وردپرس"}
              </button>
            )}
            {!image.url && !canUpload && (
              <span>
                برای افزودن تصویر به قالب، آن را دانلود و در رسانهٔ وردپرس
                بارگذاری کنید.
              </span>
            )}
            <button
              type="button"
              className="link text-error"
              disabled={upload.isPending || generate.isPending}
              onClick={() => onImage(null)}
            >
              حذف از پیش‌نویس
            </button>
          </div>
        </div>
      )}
    </fieldset>
  );
}
