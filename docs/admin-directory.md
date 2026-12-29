# Platform directory

Owners can open `/admin/users` and `/admin/organizations` or append a stable ID to either URL. The existing `/admin/billing#admin-users` link still works. The admin header returns to the project list.

## Read API

`GET /api/admin/billing?from=2026-12-01&to=2026-12-30&view=users&page=1`

The dates are inclusive UTC calendar dates. Set `view` to `users` or `organizations`. Set `id` to request one record independently of list filters. A missing record yields zero results. Support and finance retain their separate limited responses. Ordinary accounts receive HTTP 403. All responses are private and non-cacheable.

| Parameter | Values                                                                     |
| --------- | -------------------------------------------------------------------------- |
| q         | Up to 256 characters of name, email, domain, user, workspace or project ID |
| group     | all, used, unused, empty                                                   |
| status    | all, enabled, disabled, pending                                            |
| role      | all, user, admin, support, finance                                         |
| order     | new, cost, name, activity                                                  |
| page      | One-based page of 25 results                                               |

The server filters and sorts the full overview in memory before slicing. The response includes directory.total, pages, page and group counts. Activity means last recorded usage in the date range. Session time comes from the newest retained session. Shared balances belong to organizations. Detail history shows up to 200 matching events in the period. Support indicators use existing audit results and connection records.

## Rollback

Restore the preceding Vercel deployment or revert this release and rebuild. No schema change or data conversion is required. Role, access and wallet changes made through the existing controls retain their original audit records.
