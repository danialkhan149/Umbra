# Release candidate and individual record

## Work board for review

| ID | User outcome and acceptance | Dependency | Implementation | Review |
|---|---|---|---|---|
| U1 | Director compares and saves the best affordable network. Verify with an independent subset oracle. | Reference catalogue | AI-assisted | Automated checks passed |
| U2 | Observer retries after a dropped acknowledgement. Exactly one revision remains. | U1 and PostgreSQL | AI-assisted | Three-session check passed |
| U3 | Analyst can pin v3, return to v5 and export a sealed result. | U2 | AI-assisted | Browser check passed |
| U4 | Operator detects replica loss and verifies recovery. | Metrics and NGINX | AI-assisted | Local alert verified |
| U5 | Reviewer promotes the same tested digest through two approved environments. | Private repository and runners | Workflow supplied | Remote execution pending |

Done means the acceptance scenario works, isolated and integration checks pass, errors and mobile states have been reviewed, another person reviews the change, and the same version is deployed and verified with a recovery path. The local board is a starting point for the student's visible project board.

## Engineering decisions and review

- Within a zone, common weather makes multiplying failure probabilities per site incorrect. Use a maximum within each zone and multiply only between zones. Revisit this if the simulation includes measured correlations. The controlled six-site experiment and seeded oracle check this decision.
- Concurrent first writes have no row to lock. Take the transaction advisory lock first and a row lock second. A unique index alone would turn a legitimate retry into an insert error. Review the lock approach if collisions become frequent. Two first writes produced one 201 and one 409.
- Historical evidence must stay stable. Key cache entries by version and check PostgreSQL before reading Redis. This adds a database read and avoids the stale live result possible with a shared campaign-only cache key. Revisit if read traffic saturates PostgreSQL.
- Four-second polling simplifies reconnection and the ten-second propagation goal. Switch to push if many consoles increase database load. Session Context supplies credentials and role, Redux owns committed state and the journal, route parameters identify decisions, and useRemote refreshes comparisons. Form drafts and exact unresolved commands use tab session storage scoped by campaign and role. Refresh preserves them. Sign-out clears them. Expiry requires reauthentication. The supplied accounts represent one actor per role.

## AI assistance and checks

AI analyzed the paper and starter, wrote backend fixes and the UI, generated tests, updated deployment configuration and drafted this documentation. A second Python implementation checked the posterior. Browser tests uncovered a station-selector ambiguity, so explicit labels were added and the journeys repeated. The monitoring configuration was exercised locally. GitHub approvals, actual classroom submission and human usability findings require the student's own work.

## Individual evidence to add before submission

- Student name, roll number, date, scope and personally owned board items
- Personal review findings and changes with commit and PR links
- AI suggestion evaluated, independent evidence and your final decision
- Usability participant role, task, observed difficulty, change and retest result
- Private repository, board, CI run, release tag, image digest, promotion and rollback evidence

## Additional verification

Codex added two regression tests for the Gul revision sequence. Version 7 must keep CLOUD after version 8 accepts HIT. A jump from revision 1 to 3 must fail without changing the live state. The local test suite passed 30 cases. Independent review remains pending.
