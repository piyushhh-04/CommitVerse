# CommitVerse local verification checkpoint

20 December 2026. Starting commit 70a0da9 on main, clean worktree.
The owner blueprint's Markdown and five PDF pages agree in substance.
[Local setup](../DEVELOPMENT.md) contains the reproduction commands.
[Architecture](../architecture/overview.md) records storage and recovery decisions.
Use the [Hub API reference](../../apps/hub-api/README.md) and FastAPI OpenAPI
schema for the 74 operations across 51 paths. React Router declares web routes
in apps/hub-web/src/app/AppRoutes.tsx.

## Frontend refresh after 8ebb85f

21 December 2026. The web client uses CSS gradients, themed glass navigation,
a keyboard quick switcher, section links, an interactive Core example,
file copy and wrapping, and a collapsible activity list below projects.
See [the design guide](../../DESIGN.md) for visual and interaction rules.
There are no changes to the API, Core, database, billing or deployment.
Quick switch filters the first 50 personal repositories and organizations.
Use the full lists to page beyond that. File copy needs browser clipboard
access and provides a manual fallback.

- Lint, format check, typecheck, 109 unit tests and production build passed.
  The final bundles were 126.45 kB JavaScript and 14.31 kB CSS gzipped.
  The previous local landscape files are unused. Shared controls, a selectable
  SVG history with Core commands and split account screens use the same tokens.
- Chromium passed 38 responsive cases with seven viewport-specific skips.
  Seven real API cases passed against a disposable PostgreSQL database.
  With CV_VISUAL enabled, 24 page states were checked at 360, 375, 390, 768,
  1024, 1440 and 1920 pixels in light and dark. No document overflow remained
  in either theme. Two screenshot rounds at 375, 768 and 1440 pixels informed
  tighter mobile dashboard spacing, account typography and a shorter graph
  caption. The members URL shares the organization detail component. The
  captures use synthetic fixtures and sample the visible viewport. Browser
  coverage still excludes WebKit and Firefox.
- Tests cover graph and walkthrough controls, quick switching and focus
  restoration, section links, line wrapping, copy with an isolated clipboard,
  activity expansion and shared repository creation. Pytest passed 537 cases
  with one filesystem-specific skip. The test cluster was stopped afterward.

## Feature matrix

| Area and acceptance | Evidence and dependencies | Remaining boundary |
| --- | --- | --- |
| Core initializes, stages, hashes, round-trips index and objects, commits, switches, diffs, merges and transports locally | packages/commitverse-core tests include isolated Git comparisons, dirty checkout rollback, conflicts and concurrent ref checks | Loose objects only. No packfiles, network transport, automatic conflict resolution or concurrent worktree writers. |
| Lightweight tags, guarded checkout and bare edits preserve previous data | test_refs.py and test_checkout_merge.py cover Unicode, duplicate tags, stale updates, administrative paths and escaping links | Use cv tag NAME and cv rev-parse refs/tags/NAME. No annotated tags. Object payload ceiling 64 MiB. |
| Register, log in, restore, edit profile, log out and reject invalid origins and CSRF | test_auth.py, AuthProvider tests and api-integration.spec.ts with PostgreSQL | Local address-based limits reset at restart. No distributed protection. |
| Personal and organization creation, scoped naming, permissions, invitations, archive, restore, controlled deletion | test_repositories.py, test_organizations.py, test_collaboration.py and real browser CRUD | Invitations use manual tokens. Deletion retains metadata tombstones. Archive preserves settings and access management. |
| Team management rejects outsiders and non-managers | Composite membership constraints, test_team_scope_and_search, browser team creation and assignment | Teams group members. They confer no implicit repository access. |
| Search, branches, tree, file, history, first-parent diff and deep links | RepositoryBrowsePanel tests, API browse tests, browser reload and back navigation, privacy regression for ordinary members | Only ready public repositories allow anonymous browsing by ID. Bounded text and history views. |
| README commit, new branch, review, merge, tag, release, archive and restore | Publishing service, test_publishing_and_merge and real browser release flow | README editor accepts 65,536 characters. Releases reference existing lightweight tags. No general web file editor. |
| Issues, comments, PR reviews, approval and merge policy | Collaboration API and browser tests. Protected approvals exclude author, count latest review per writer for current source. Merge checks current source and advances target by compare-and-swap. | Branch protection configuration is API-only. No draft PRs. Unsupported merges report conflicts. |
| Local workflow and analysis integrations | Workflow parsing, scheduling, cancellation, local query and provider error tests | No live Docker run or external model verification. Worker needs local images. No hosted CI or AI. |
| Recovery and tenant safety | PostgreSQL race tests, filesystem failure injection, private search and reader-write denial, guarded ref updates | No distributed transaction or automated repair. Rehearse restore on copies before real use. |

## Verification and review before the frontend refresh

- Python 3.14, FastAPI 0.162.2, SQLAlchemy 2.1.8, Psycopg 3.3.8,
  Alembic 1.20.1 and PostgreSQL 17.11. Pytest passed 537 tests including
  PostgreSQL checks. The filesystem cannot create the non-UTF-8 fixture, so
  one test skipped. Warnings cover TestClient deprecation and SQLite expression
  index reflection. No real database or repository was migrated.
- Migration d49bc51032ef follows c3f7a9e5b214. It adds teams, team_memberships,
  releases, repositories.archived, pull_request_reviews.source_commit and
  lookup indexes. Total 24 tables. Tested upgrade and schema comparison on
  PostgreSQL plus fresh migration for the browser and SQLite migration cycles.
- On 100 users and 10,000 synthetic repositories in a rolled-back PostgreSQL
  transaction, EXPLAIN ANALYZE used the personal slug index for a scoped lookup
  (0.008 ms) and a bitmap index scan for 50 recent ready rows (0.110 ms).
  These are local single-run baselines. No prior comparable benchmark exists.
- Node 26.12.1 and npm 11.20.0. Lint, format, typecheck, all 109 Vitest tests
  and production build passed. Vite emitted 123.71 kB gzip JavaScript and
  15.55 kB gzip CSS. Playwright passed 32 responsive cases with seven
  viewport-specific skips, plus seven real API cases against PostgreSQL.
- Browser review covered landing, registration, dashboard, teams, repository
  files and diff views. Checked light and dark at 360, 390, 768, 1024, 1440
  and 1920 CSS pixels. Inspected narrow and desktop screenshots. Fixed 33 px
  and 3 px overflow on the two narrowest widths. The publishing test checks
  console, page and HTTP failures. This is Chromium evidence only.
- Removed duplicate API prefixes, tightened search isolation, denied reader
  writes to workflow operations and enforced branch policy on direct edits.
  Hub validates storage roots and bounds object, index and diff traversal.
  Raw Markdown stays plain text. npm audit returned zero known vulnerabilities.
  pip check passed dependency consistency. pip-audit was unavailable.
- No deployment, billing or live account setup. Preserve single-process local
  operation. Next checks for any extension are a disposable backup restore,
  separate trusted worker environment and broader assistive-technology testing.
  Use git log and git status for delivery state. Never force push.
