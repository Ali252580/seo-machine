import { useId, useState } from "react";
import { parseResearchTarget } from "@/shared/researchScope";

export function projectProblem(name: string, domain: string) {
  if (!name.trim())
    return { field: "name", message: "نام پروژه را وارد کنید." };
  if (domain.trim() && !parseResearchTarget(domain, "domain").ok)
    return {
      field: "domain",
      message: "دامنه‌ای مثل example.com یا نشانی کامل سایت را وارد کنید.",
    };
  return null;
}

export function useProjectFields(name: string, domain: string) {
  const id = useId();
  const [submitted, setSubmitted] = useState(false);
  const problem = projectProblem(name, domain);
  return {
    id,
    problem: submitted ? problem : null,
    validate(form: HTMLFormElement) {
      setSubmitted(true);
      if (!problem) return true;
      form
        .querySelector<HTMLInputElement>("input[name=" + problem.field + "]")
        ?.focus();
      return false;
    },
  };
}
