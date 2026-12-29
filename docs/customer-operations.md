# Customer operations

The owner overview at `/admin/billing#admin-health` shows current milestones for members of active projects. The date selection limits the signup cohort when the checkbox is selected. An active project without a domain remains a draft. Repeat use means verified project reports on multiple days. Payment means a credited gateway purchase in a member workspace. Neither is proof that the member personally initiated the action.

Search Console status uses the cached monitor result, data end date and grant metadata. Access expiry with a usable refresh grant alone does not require reconnection. Missing credentials and monitor access errors do. The dashboard makes no provider request. Analytics shows grant configuration only. Search data older than 14 days and rank results older than 30 days are flagged.

## Operations

Owner-only server functions `changeTicket` and `changeLimit` validate the inputs defined in `src/shared/customerOps.ts`. Both require a reason and append an immutable event within the transaction. A ticket update requires the current version. Support sees assigned status and category without notes or financial data. No message is sent.

Monthly limits are integer credits per organization, member within organization or project. Null removes a limit. Zero blocks paid usage. The shared debit path serializes changes per workspace, checks current UTC calendar month totals and active holds, and commits the debit and ledger together. The hosted SERP rank client holds the maximum page cost before lookup and settles actual billable pages. Holds expire after 15 minutes. Other providers use the central debit check without a pre-call reservation. The existing verified administrator exemption is preserved.

## Release and recovery

Apply PostgreSQL migration 0039 or SQLite migration 0058 before the code. No historical wallet or usage rows are rewritten. To revert, drain active rank checks and restore the preceding application deployment. Keep the additive tables and audit history. The preceding code does not enforce new limits, so pause paid work if active caps must remain enforced during rollback.
