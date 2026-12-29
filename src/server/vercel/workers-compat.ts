import { waitUntil } from "@vercel/functions";

// Preserve the Worker environment variable API while routes migrate to Vercel.
// Resource bindings are intentionally absent: callers must use a Vercel-backed
// implementation before those features can be enabled.
export const env = process.env;
export { waitUntil };

// These must be constructible base classes so modules that extend them can
// load under Vercel. Fail only when the unsupported binding is instantiated.
abstract class UnavailableBinding {
  static readonly resource: string;
  constructor(..._args: unknown[]) {
    throw new Error(
      `Cloudflare ${new.target.resource} require a Vercel implementation`,
    );
  }
}
export class WorkflowEntrypoint extends UnavailableBinding {
  static override readonly resource = "Workflows";
}
export class DurableObject extends UnavailableBinding {
  static override readonly resource = "Durable Objects";
}
export class WorkerEntrypoint extends UnavailableBinding {
  static override readonly resource = "Worker entrypoints";
}
