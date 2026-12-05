# Rank tracking on Vercel

Open the project's **ردیابی رتبه** page, add its domain and market, then enter one keyword per line. Saving new keywords requests a first check. The domain page shows stored keywords even if the check cannot start. A result belongs to a particular device and search market. A provider failure does not establish that the domain was absent from Google.

## Production settings

- Iran uses `DATAFORSEO_API_KEY` (the Basic credential expected by the existing DataForSEO integration), or the dedicated service configured with both `IRAN_SERP_API_URL` and `IRAN_SERP_API_SECRET`. See [the Iran service](../services/iran-serp-api/README.md).
- Other markets prefer `SCRAPINGDOG_API_KEY`, then `SERPAPI_API_KEY`, then `DATAFORSEO_API_KEY`. A configured credential can still be expired, out of credit or rejected for a location. A failed search is never retried in a different market.
- Keep secrets in the production environment and redeploy after changing them. The setup check on the domain page reports missing configuration without returning credentials.
- A DataForSEO HTTP 402 is a provider billing failure. Check the balance of the DataForSEO account associated with the production key. For Iran, an explicitly configured private service is used for that run after this rejection. An ambiguous timeout or chargeable task error does not trigger a replay.
- `CRON_SECRET` protects the daily Vercel request to `/api/rank-tracking/tick` at 10:00 UTC. Only active due trackers with words are eligible. Manual-only trackers are excluded. Existing plan and credit rules still apply. The scheduler processes domains in due order within a bounded execution window. Remaining due trackers wait for the next tick.
- A partial check preserves the device results it received. For large lists, the next check prioritizes words with older or missing samples. Check the latest run after a timeout or provider failure.

Local regression coverage includes a migrated SQLite database, real rank extraction and synthetic provider responses in `rankTrackingFlow.test.ts`. Running the standard tests does not spend search credits.
