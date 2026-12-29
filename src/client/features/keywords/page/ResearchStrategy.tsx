import { keys as typedKeys } from "remeda";
import { BrainMatches } from "@/client/features/projects/project-context/ProjectBrainPanel";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  goals,
  type Goal,
  formatFor,
  formats,
  researchShortlist,
} from "@/shared/keywordStrategy";
import type { KeywordResearchControllerState } from "./types";
import { KeywordBookmark } from "./KeywordBookmark";

export function ResearchStrategy({
  controller,
}: {
  controller: KeywordResearchControllerState;
}) {
  const {
    projectId,
    searchedKeyword: seed,
    filteredRows,
    bookmarks,
  } = controller;
  const [goal, setGoal] = useState<Goal>("growth");
  if (!seed) return null;
  const choices = researchShortlist(filteredRows, seed, goal);
  const pending = [seed, ...choices.map((item) => item.row.keyword)].filter(
    (phrase) => !bookmarks.has(phrase),
  );
  return (
    <section className="rounded-2xl border border-primary/20 bg-base-100 px-4 py-3 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex min-w-0 items-center flex-wrap gap-2">
          <h2 className="font-semibold break-words">
            موضوع اصلی «<bdi>{seed}</bdi>»
          </h2>
          <KeywordBookmark phrase={seed} bookmarks={bookmarks} label />
        </div>
        <Link
          to="/p/$projectId/saved"
          params={{ projectId }}
          className="link link-primary text-sm"
        >
          کلمات ذخیره‌شده و برنامهٔ محتوا
        </Link>
      </div>
      <BrainMatches projectId={projectId} keyword={seed} />
      {choices.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-primary">
            استراتژی تحقیق · {choices.length.toLocaleString("fa-IR")} پیشنهاد از
            نتایج فعلی
          </summary>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm">
              هدف
              <select
                className="select select-sm w-auto"
                value={goal}
                onChange={(event) =>
                  setGoal(
                    typedKeys(goals).find(
                      (key) => key === event.target.value,
                    ) ?? goal,
                  )
                }
              >
                {Object.entries(goals).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!pending.length || bookmarks.pending}
              onClick={() => bookmarks.save(pending)}
            >
              {pending.length
                ? "ذخیرهٔ " +
                  pending.length.toLocaleString("fa-IR") +
                  " عبارت جدید"
                : "همه ذخیره شده‌اند"}
            </button>
          </div>
          <p className="my-2 text-xs leading-6 text-base-content/70">
            {goal === "growth"
              ? "اولویت با عبارت‌های دارای حداقل ۳۰ نمایش و رتبهٔ میانگین ۴ تا ۲۰ است."
              : goal === "sales"
                ? "عبارت‌های خرید، قیمت و خدمات در اولویت‌اند."
                : "برای پیدا کردن زاویه‌های متفاوت، اول از هر نوع محتوا یک نمونه می‌بینید."}{" "}
            نبود دادهٔ سرچ کنسول به‌تنهایی به معنی نبود صفحه نیست.
          </p>
          <ul className="grid gap-x-5 sm:grid-cols-2">
            {choices.map(({ row, reason }) => (
              <li
                key={row.keyword}
                className="flex gap-2 items-center justify-between border-t border-base-200 py-2"
              >
                <div className="min-w-0 text-sm">
                  <bdi className="font-medium break-words">{row.keyword}</bdi>
                  <div className="text-xs leading-6 text-base-content/70">
                    {formats[formatFor(row.keyword)]} · {reason}
                    {row.siteStats &&
                      " · " +
                        row.siteStats.impressions.toLocaleString("fa-IR") +
                        " نمایش · رتبهٔ " +
                        row.siteStats.position.toLocaleString("fa-IR", {
                          maximumFractionDigits: 1,
                        })}
                    {row.searchVolume != null &&
                      " · حجم ماهانه " +
                        row.searchVolume.toLocaleString("fa-IR")}
                  </div>
                </div>
                <KeywordBookmark phrase={row.keyword} bookmarks={bookmarks} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
