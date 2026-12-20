# CommitVerse Project Context

This document defines durable project direction and working conventions. It
does not imply that planned components or features have been implemented.

## Current work

[Product](PRODUCT.md) defines the local development scope.
[Engineering status](docs/engineering/STATUS.md) records the current feature matrix,
verification results and next actions. The older handover and milestone roadmaps are historical.
Use [local setup](docs/DEVELOPMENT.md) and the root [agent guide](AGENTS.md).

## Architecture

- Keep the system modular, with clear boundaries between the version control
  engine, backend/API, frontend, and future AI capabilities.
- Place the independently installable Core package under
  `packages/commitverse-core/`, with source in
  `packages/commitverse-core/src/commitverse_core/` and tests in
  `packages/commitverse-core/tests/{unit,integration,compatibility}/`.
- Keep Git repository objects and version-control data separate from Hub
  application metadata, such as users, permissions, and collaboration records.
- Define explicit interfaces between components. Do not make one component's
  internal storage format an accidental dependency of another.
- Keep deployment and infrastructure concerns distinct from product logic.
- Hub's accepted initial architecture is a modular monolith, not microservices;
  its proposed architecture, data model, security boundaries, and roadmap are
  documented under `docs/hub/`.
- CommitVerse follows the permanent strict zero-cost policy in
  `docs/infrastructure/zero-cost-policy.md`: it must not require or incur
  payment. Approved planned services are Cloudflare Pages Free, Cloudflare
  Workers Free for lightweight endpoints only, and Neon PostgreSQL Free.
  Core repository data remains on the local filesystem during development.
  AWS, Render, Fly.io, Railway, Supabase, and paid or quota-overrun usage are
  excluded. Free-quota exhaustion must pause, degrade, or migrate a feature
  without incurring charges.
- Hub development remains local: there is no verified, approved zero-cost host
  for the complete Python FastAPI application plus filesystem-backed Core
  repository storage. Cloudflare Pages Free, suitable lightweight Workers Free
  endpoints, and Neon PostgreSQL Free are planned only; they are not provisioned.
  Workers must not run the Python Git engine. Deployment requires separate
  verification of a compliant Python runtime and repository-storage solution.
- Local validation uses PostgreSQL 17 and Psycopg 3. Keep test databases disposable
  and use a dedicated storage root outside this source tree.
- Record significant architectural choices in `docs/decisions/`.

The architecture overview is in `docs/architecture/overview.md`.

## Development environment and workflow

Use the repository-root virtual environment and independently installable Core
and Hub packages. Python manifests specify ranges. The web app pins its dependency
graph in package-lock.json. PostgreSQL stores relational data and Core owns the
on-disk repositories. Never use an existing development database for destructive tests.

- Core source includes `repository.py` for repository initialization and
  discovery, `trees.py` for Git tree payloads, `index.py` for index-v2
  persistence, `staging.py` for worktree staging, `commits.py` for commit
  payloads, `refs.py` for loose refs and `HEAD`, `commit_service.py` for commit
  creation, `history.py` for parent traversal, `status.py` for read-only
  snapshot comparison, `diff.py` for unified text diffs, and `cli.py` for the
  `cv` entry point. `objects/format.py` and `objects/store.py` provide
  canonical object bytes, hashing, and verified loose-object storage. Repository
  capability modeling supports bare repositories for object and reference
  operations; worktree operations require a non-bare repository. Local
  filesystem transport, bounded fetch, push, and clone library operations are
  implemented; network Git transport is not.
  Compatibility tests invoke Git only in isolated temporary repositories.
  `checkout.py`, `merge_base.py`, and `merge.py` provide type-aware rollback
  for checkout transitions, iterative ancestry, and basic merges; network
  transport is not implemented. Checkout rollback covers tracked filesystem
  entries, the index, and refs, while reporting rollback failures rather than
  suppressing them.
- Docker is optional for the app and required for live workflow containers.
- Document setup and execution commands as project workflows are established.
- Hosted deployment and cloud storage remain deferred until their appropriate
  development stage. Local PostgreSQL 17.11 is verified; database connection
  and migration infrastructure do not provision hosted services or make the
  planned infrastructure available.

## Engineering conventions

- Use modular architecture, clear names, and focused responsibilities.
- Follow Python best practices and add type hints to Python code.
- Prefer the standard library and existing project utilities; avoid
  unnecessary dependencies.
- Add meaningful tests for implemented behavior and run the relevant checks.
- Document behavior, limitations, and architectural decisions where useful.
- Never hardcode credentials, tokens, or other secrets. Use an appropriate
  configuration mechanism when one is introduced.
- Surface errors clearly; do not silently substitute success-shaped defaults.
- Preserve existing behavior when changing code and avoid unrelated changes.
- Keep claims in code, documentation, and user-facing output aligned with what
  has actually been implemented and verified.

## Dependency rules

- Do not add a dependency just to replace a small amount of practical standard
  library functionality.
- Do not use GitPython or another existing Git engine as a substitute for
  implementing CommitVerse Core's Git internals.
- Add dependencies only when justified by a concrete requirement; document
  significant choices and update the appropriate dependency manifest when
  manifests exist. Core's Python dependencies belong in its package-level
  `pyproject.toml`, separated into production and development requirements.
- Do not install or configure planned technologies before the project needs
  them.

## Copilot and contributor guidelines

- Inspect relevant files and current project conventions before editing.
- Make precise, complete changes within the requested scope; do not overwrite
  user work or create unrelated files.
- For a documentation or design task, do not invent implemented behavior,
  APIs, schemas, or deployment details.
- Distinguish current implementation from future plans in documentation.
- Prefer focused tests and validation appropriate to the change; report checks
  that were not run.
- Ask for clarification when a consequential design decision cannot be
  reasonably inferred.
- Do not initialize another Git repository or add tooling without an explicit
  project need.

## Design identity

For product UI, use warm white and charcoal foundations with muted peach and
sage accents, refined editorial typography, balanced spacing, subtle shadows,
precise borders, and responsive layouts. Use transitions intentionally. Avoid
generic AI SaaS styling, excessive gradients, neon, glow, unnecessary
animations, clutter, and oversized generic cards.
