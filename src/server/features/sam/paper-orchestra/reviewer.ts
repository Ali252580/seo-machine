import { APICallError, generateText, type LanguageModel } from "ai";
import type { ReviewCall } from "./refinement";

/** Keep optional editorial passes within the article turn. Billing errors propagate. */
export function createReviewer(options: {
  model: LanguageModel;
  signal: AbortSignal;
  canSpend: () => Promise<boolean>;
  onStepFinish: (step: {
    providerMetadata?: unknown;
    response?: { modelId?: string };
  }) => Promise<void>;
}): ReviewCall {
  return async (stage, system, prompt) => {
    if (options.signal.aborted || !(await options.canSpend())) return "";
    const abortSignal = AbortSignal.any([
      options.signal,
      AbortSignal.timeout(stage === "edit" ? 18000 : 12000),
    ]);
    let recording = false;
    try {
      const result = await generateText({
        model: options.model,
        system,
        prompt,
        maxRetries: 0,
        maxOutputTokens: stage === "edit" ? 1600 : 700,
        abortSignal,
        onStepFinish: async (step) => {
          recording = true;
          await options.onStepFinish(step);
          recording = false;
        },
      });
      return result.finishReason === "stop" ? result.text : "";
    } catch (error) {
      if (!recording && (abortSignal.aborted || APICallError.isInstance(error)))
        return "";
      throw error;
    }
  };
}
