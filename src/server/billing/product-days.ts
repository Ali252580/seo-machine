// Keep only the first observation per person, UTC day and action.
export async function observeDay(
  uid: string,
  kind:
    | "sign_in_success"
    | "report_completed"
    | "domain_added"
    | "job_failed"
    | "google_connected",
) {
  if (!uid || uid === "system") return;
  try {
    const [{ db }, { productDays }] = await Promise.all([
      import("@/db"),
      import("@/db/schema"),
    ]);
    const at = new Date().toISOString();
    await db
      .insert(productDays)
      .values({
        id: JSON.stringify([uid, kind, at.slice(0, 10)]),
        uid,
        kind,
        at,
      })
      .onConflictDoNothing();
  } catch {
    console.warn("Could not record product activity", kind);
  }
}
