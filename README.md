# CommitVerse

CommitVerse combines a Python version-control engine with a local repository host.
Use Core to work with loose Git objects, commits and branches. In Hub, create
personal or organization repositories, invite collaborators, edit a README,
discuss issues, review changes, merge and publish a tagged release.

Start with [local setup and verification](docs/DEVELOPMENT.md).
See the [evidence matrix and limitations](docs/engineering/STATUS.md) for current coverage,
[product direction](PRODUCT.md) and [contributor guidance](AGENTS.md).
Deployment is deferred under the [zero-cost policy](docs/infrastructure/zero-cost-policy.md).

## Technology direction

- **Backend:** Python, FastAPI, PostgreSQL, SQLAlchemy, and Pydantic.
- **Version control engine:** Python standard library wherever practical.
- **Frontend:** React and Tailwind CSS.
- **Infrastructure and testing:** Pytest is used for Core and Hub API tests;
  Docker/Compose are optional infrastructure for reproducible
  multi-service environments.
- **Future AI:** PyTorch and Hugging Face Transformers.

Hub API and the Hub Web app have package-level dependencies
for their local foundations. Hosted services remain unprovisioned, and planned
technologies are not a declaration that all product workflows are available.

## Development environment

Python development uses the repository-root `.venv`; project dependencies must
not be installed globally. Core has an independently installable package with
its own `pyproject.toml` under `packages/commitverse-core/`, with production and
development dependencies separated. Core is installed in editable mode in the
local development environment. The `dev` extra includes Pytest. Whether the
monorepo needs a root-level `pyproject.toml` for workspace-wide configuration
remains undecided; it would not replace Core's package-level configuration.
Docker may complement local development and provide reproducible environments
and containerized application services; the standalone Core engine runs independently of Docker.

## Status

**Core repository, tree, staging, commit, checkout, and merge foundation.** The independently
installable Python package provides `cv init`, object writing/inspection,
`cv add [<path> ...]`, `cv add -A`, `cv write-tree`, `cv ls-files`,
`cv commit -m`, `cv branch [--list|<name>]`, `cv rev-parse <revision>`, `cv tag [name]`, and
`cv log`. It also provides `cv status`, `cv diff`, and `cv diff --cached`.
Core implements canonical blob/tree/commit envelopes and SHA-1 IDs, zlib
loose-object storage with integrity validation, Git-compatible trees and
index-v2 staging, commit parsing/creation, loose branch refs, symbolic and
detached `HEAD`, branch listing/creation, revision resolution, deterministic
parent-history traversal, and read-only comparison of `HEAD`, index, and
worktree state. Unit, integration, and isolated external Git compatibility
tests cover object, tree, index, commit, ref, history, checkout, merge, status,
and diff behavior.

This is a limited foundation, not a complete Git replacement. Core supports
bare repositories for object and reference operations; staging, status, diff,
checkout, switch, and worktree merge operations require a non-bare repository.
Merge conflict resolution, recursive/octopus merges, rebase, remote management,
network transport, and packfiles are not implemented. Local loose-object fetch,
fast-forward-only push to bare repositories, and temporary-directory clone are
implemented without claiming full Git compatibility. Checkout supports `HEAD`, local branch names, `refs/tags/<name>` and full
40-character commit IDs; commit-ID checkout detaches `HEAD`. Checkout uses a
temporary, type-aware transaction backup to restore tracked files, directories,
symlinks, modes, the index, and refs after an injected or operational failure;
rollback errors are reported explicitly. Conflicting merges fail without
creating a merge commit. Merge commits resolve author and committer identities
using configured values and the documented environment overrides. Commit
creation requires configured identity and `-m`; an empty
initial commit or unchanged tree is rejected. Optional commit headers and
signatures, packed refs, index extensions other than `TREE`, advanced Git
ignore semantics, and non-v2 indexes are unsupported. Status/diff do not
detect renames; diff excludes untracked files, treats non-UTF-8 or NUL-bearing
content as binary, and buffers tracked file contents in memory. Full Git
ignore semantics, color/porcelain output, and complete Git status/diff
compatibility are not claimed. `cv init --bare <path>` initializes a bare
repository. Remote management and network transport remain planned. Hub details are in the [API reference](apps/hub-api/README.md).
