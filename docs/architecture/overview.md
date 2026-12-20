# CommitVerse Architecture Overview

## Status

This document describes the current implemented architecture of CommitVerse
Core and the intended future shape of the broader platform. It is a current
engineering reference, not a promise of a complete Git replacement or completed
Hub/AI product work.

## System shape

CommitVerse is organized as a modular monorepo with three product areas:

1. **CommitVerse Core** implements the Git-like version control engine and
   repository operations in Python.
2. **CommitVerse Hub** provides a local-development FastAPI foundation,
   browser-session authentication, owner-only personal repository management,
   and organization metadata/membership APIs integrated with Core.
3. **CommitVerse AI** is the planned AI-powered developer assistant layer.

Core and Hub API code are implemented within their documented limits. AI
remains future scope.

Core is an independently installable Python package under
`packages/commitverse-core/`, with source in
`packages/commitverse-core/src/commitverse_core/` and tests in
`packages/commitverse-core/tests/{unit,integration,compatibility}/`.

## Current Core architecture

The current implementation is responsible for repository metadata, object
storage, index management, tree serialization, staging, commits, refs, history,
status diffing, safe checkout/switching, merge-base discovery, basic merging,
and the `cv` CLI surface.

### Repository and object model

- `repository.py` initializes and discovers bare and non-bare repositories.
- `objects/format.py` defines canonical Git-compatible object serialization and
  SHA-1 hashing.
- `objects/store.py` reads and writes verified loose objects in the `.git/objects`
  directory using zlib-compressed canonical payloads.

These modules define the underlying object database and repository root layout.
Bare repositories expose object and reference capabilities without a working
tree; worktree operations remain non-bare capabilities.

### Index, tree, and staging

- `index.py` provides Git index-v2 parsing and serialization, checksum
  validation, path validation, stage handling, duplicate detection, and atomic
  replacement.
- `trees.py` serializes and parses Git tree objects and rebuilds nested tree
  structures from stage-zero index entries.
- `staging.py` stages files and directories from the working tree into the index,
  including basic `.gitignore` handling, symlink support, and safe repository
  scans.

This layer converts the working tree into a Git-like staged snapshot stored in
`.git/index`.

### Commits, refs, and history

- `commits.py` defines commit payload structure, serialization, validation, and
  parse logic.
- `refs.py` manages loose branch refs, `HEAD`, and branch validation.
- `commit_service.py` creates commits from the current index and advances HEAD.
- `history.py` traverses reachable parent history and formats commit metadata.
- `checkout.py` preflights and applies safe worktree/index/HEAD transitions.
- `merge_base.py` finds deterministic common ancestors and detects graph cycles.
- `merge.py` performs fast-forward and basic three-way merges.

This layer turns staged tree snapshots into commit objects and valid branch
state.

### Status and diff

- `status.py` compares HEAD, index, and working tree snapshots and reports
  staged, unstaged, and untracked state.
- `diff.py` generates deterministic unified diffs for staged or working-tree
  changes without mutating repository data.

This is a read-only comparison layer, not a complete Git status/diff clone.

### CLI

- `cli.py` is the `cv` command entrypoint.

Supported commands in the current implementation:

- `cv init [path]`
- `cv init --bare <path>`
- `cv hash-object -w <file>`
- `cv cat-file -t <object_id>`
- `cv cat-file -s <object_id>`
- `cv cat-file -p <object_id>`
- `cv add [-A] [paths ...]`
- `cv write-tree`
- `cv ls-files`
- `cv commit -m "message"`
- `cv branch [--list] [name]`
- `cv rev-parse <revision>`
- `cv log`
- `cv status`
- `cv diff [--cached]`
- `cv switch <branch>`
- `cv checkout <HEAD|branch|full-commit-id>`
- `cv branch -d <merged-branch>`
- `cv merge <branch>`

## Communication boundaries

Hub coordinates personal repository metadata and bare-repository lifecycle
workflows with Core through a narrow in-process adapter. Its API includes
organization metadata and membership operations with role-based authorization.
Repository HTTP operations include personal-owner and organization-owner/admin
metadata lifecycle routes plus manager-controlled direct permission grants;
bounded tree/blob/history browsing is implemented for authorized users, with
validated local branch/tag selection, reachable commit details, and bounded
first-parent diffs. Ready public repositories can be browsed anonymously in
read-only mode by repository ID. Signed-in search includes public repositories. Organization and repository invitation web
workflows support manual token sharing and authenticated acceptance. Network
Git and advanced diff operations are not implemented.

The Hub design is a Python/FastAPI modular monolith with a React/Tailwind
frontend, PostgreSQL application metadata, SQLAlchemy, Alembic, REST under
`/api/v1`, opaque server-side browser sessions, local filesystem repository
storage during development, and a dedicated Core adapter. The architecture is
documented in [`../hub/architecture.md`](../hub/architecture.md), with schema,
security, and roadmap details in the linked Hub documents. These documents
distinguish the working local API from unimplemented product scope.

Local analysis uses a bounded text index, a deterministic provider and an optional
local Ollama adapter. A hosted AI assistant remains outside the local product.

### Publishing boundary

The workspace endpoints authorize a user, lock the repository row and call
`repositories/publishing.py`. Core creates immutable objects and atomically
compares the previous branch tip before publishing a README commit. Branch and
lightweight tag creation require an absent destination. A release records the tag
and its commit ID at publication. Bare PR merges target the named branch without
switching HEAD. Historical review records without a source commit cannot satisfy
protected approvals. Team membership is roster-only, with composite foreign keys
to the team and organization membership. Access continues to depend on explicit
repository grants or organization management rights.

A database rollback cannot undo ref publication. On an interrupted write, inspect
the current ref, history and audit event first. Reload before retrying. A stale
edit or duplicate tag fails closed. For an open PR whose tip already landed,
verify the source and target have not advanced before retrying the merge. The
ancestor check permits completion without a duplicate merge commit. Preserve
unreachable objects for inspection. See [recovery](../DEVELOPMENT.md).

## Storage separation

- **Version control data:** Core owns repository objects, refs, index, and tree
  data.
- **Application metadata:** Hub owns repository hosting metadata such as users,
  permissions, and collaboration records.
- **Separation boundary:** Do not treat database metadata as a substitute for
  the repository object store.
- **AI data:** No AI persistence or retention model is implemented.

## Planned technology boundaries

- **Core:** Python standard library wherever practical.
- **Hub:** Python, FastAPI, PostgreSQL, SQLAlchemy, and Pydantic are used by
  the local API foundation.
- **Frontend:** React, TypeScript, Vite, and Tailwind CSS implement the current
  Hub Web landing page, authentication foundation, and personal repository
  workflows.
- **Infrastructure:** Docker/Compose are optional future tools for reproducible
  multi-service environments; the current local workflow does not require them.
- **AI:** PyTorch and Hugging Face Transformers are planned for future work only.

These technology choices are not a claim that the referenced services are
configured or running.

### Strict zero-cost infrastructure policy

CommitVerse must not require or incur any payment. The permanent policy is
defined in [`docs/infrastructure/zero-cost-policy.md`](../infrastructure/zero-cost-policy.md).
The approved planned infrastructure is Cloudflare Pages Free for the frontend,
Cloudflare Workers Free for lightweight API endpoints only, Neon PostgreSQL
Free for application data, local filesystem storage for Core repository data
during development, and GitHub for source and collaboration.

Cloudflare Workers must not run the full Python Git engine. Cloudflare R2 is
deferred unless a genuinely no-billing setup becomes possible. AWS, Render,
Fly.io, Railway, and Supabase are excluded; Neon is the selected PostgreSQL
service. There is currently no verified approved zero-cost hosting solution
for the complete Python FastAPI application and filesystem-backed repository
storage. Hub development remains local and Hub is not cloud-deployment-ready.
Deployment requires separate verification of a compliant Python runtime and
repository-storage solution. Hosting, deployment, database provisioning, and
cloud storage remain planned rather than implemented. If a free quota is
exhausted, a feature must pause, degrade gracefully, or migrate without
incurring charges.

## Development environment and deployment

Python development uses the repository-root `.venv`, which is excluded from Git.
Core configuration lives in `packages/commitverse-core/pyproject.toml` and the
package is installed in editable mode for local development. Project packages must
not be installed globally.

Local Core development and tests work without Docker. Docker is infrastructure,
not a prerequisite for the Engine in its current form.

## Current architectural limitations

The current Core implementation is intentionally limited and does not claim full
Git compatibility.

Known limitations include:

- no conflict-resolution workflow or recursive/octopus merges
- no packed refs or reflog support
- no network Git transport or repository hosting workflows; local filesystem
  transport, bounded local fetch, fast-forward-only local push, and safe local
  clone are implemented as library operations
- no packfile handling
- no rename detection in status or diff
- partial `.gitignore` semantics
- no support for index extensions beyond the documented `TREE` subset
- no concurrent index lock protocol
- no complete Git ignore/status/diff compatibility
- tracked file content is buffered in memory for status/diff operations

## Further work

External invitation email, general-purpose web file editing, network Git,
distributed locking and deployment remain outside the verified workflow.
See the [current evidence matrix](../engineering/STATUS.md).
