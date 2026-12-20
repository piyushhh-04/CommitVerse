# CommitVerse local development

Use Python 3.11+, Node 26, npm 11 and local PostgreSQL 17. Run from the
repository root. Use the existing virtual environment or create it with
`python3 -m venv .venv`. Install project dependencies only if missing.

```sh
source .venv/bin/activate
python -m pip install -e 'packages/commitverse-core[dev]' -e 'apps/hub-api[dev]'
(cd apps/hub-web && npm ci)
```

Set HUB_DATABASE_URL privately in the shell to a local PostgreSQL database
using the SQLAlchemy postgresql+psycopg driver. Do not overwrite an existing
.env or paste connection strings into logs. Use a dedicated private directory
outside the checkout for HUB_REPOSITORY_STORAGE_ROOT. The default is
~/.commitverse/repositories. Back up existing data before upgrading.
For a fresh local development database, start the API and UI in separate shells.

```sh
source .venv/bin/activate
(cd apps/hub-api && alembic upgrade head && alembic current)
commitverse-hub
```

```sh
cd apps/hub-web
npm run dev
```

Open http://127.0.0.1:5173 and check http://127.0.0.1:8000/api/v1/health.
Vite forwards /api/v1 to the API. Register a local fixture account. Use
the [web walkthrough](../apps/hub-web/README.md#publishing) to verify a release.

## Verification

Use only a disposable database for HUB_TEST_DATABASE_URL. The macOS test
cluster below listens on a Unix socket in a private temporary directory.
Keep this shell open until the suites finish. Select an unused port.

```sh
source .venv/bin/activate
cluster=$(mktemp -d /private/tmp/cvpg.XXXXXX)
initdb -D "$cluster/data" --locale=C -E UTF8 -A trust
pg_ctl -D "$cluster/data" -l "$cluster/server" -o "-k $cluster -h '' -p 55478" start
export HUB_TEST_DATABASE_URL="postgresql+psycopg://localhost/postgres?host=$cluster&port=55478"
(export HUB_DATABASE_URL="$HUB_TEST_DATABASE_URL" && cd apps/hub-api && alembic upgrade c3f7a9e5b214 && alembic upgrade head && alembic check)
python -m pytest packages/commitverse-core apps/hub-api -q
(cd apps/hub-web && npm run lint && npm run format:check && npm run typecheck && npm test && npm run build)
(cd apps/hub-web && npm run test:e2e)
(cd apps/hub-web && CV_VISUAL="$cluster/screens" HUB_BROWSER_TEST_POSTGRES="$HUB_TEST_DATABASE_URL" npm run test:api-integration)
pg_ctl -D "$cluster/data" stop
```

Playwright needs a local Chromium installation. Without HUB_BROWSER_TEST_POSTGRES,
the integration server uses disposable SQLite. With it, migrations run in a new
randomly named PostgreSQL schema that is dropped on normal shutdown. Keep all
traces, logs and test-cluster contents private. They can include fixture tokens.

## Backup and recovery

Stop writers and the worker. Take a PostgreSQL custom-format dump with pg_dump
using a protected local service definition, and snapshot the complete matching
private Core root, preserving modes and symlinks. Record the Alembic revision.
Keep the pair private. Restore with pg_restore into an empty disposable database
and a separate private storage directory. Point an isolated API instance at the
pair. Check the migration revision, active repository IDs, refs, tree reads,
history and a sample private grant before any cutover. Preserve the originals.
For a failed provisioning or deletion operation, inspect its lifecycle and audit
trail and retry through the owner route. Never manually remove a storage key
based solely on its absence from a listing. See [publication recovery](architecture/overview.md#publishing-boundary).

## Optional local containers

Compose can run PostgreSQL, API and worker. Review the environment and volume
configuration first. The worker requires trusted, already installed images and
a dedicated workspace volume. Do not run untrusted workflows on the host.

## CI worker

The worker is also started by the Compose `worker` service. It:

- polls for pending execution records;
- clones the authorized repository with CommitVerse Core;
- executes workflow steps in Docker containers;
- persists logs and success/failure state.

Example workflow:

```yaml
name: python-quality
trigger: push
jobs:
  test:
    image: python:3.12-slim
    timeout: 300
    memory_bytes: 536870912
    environment:
      PYTHONDONTWRITEBYTECODE: "1"
    steps:
      - run: python -m compileall -q .
```

Supported triggers are `push`, `pull_request`, and `manual`. The first
implementation executes jobs serially and does not claim GitHub Actions
compatibility.

## Docker threat model

The runtime disables container networking, drops Linux capabilities, prevents
privilege escalation, applies memory/CPU/PID limits, and uses read-only container
root filesystems. Repository workspaces are bind-mounted read/write. The Docker
socket is mounted only into the local worker and must not be exposed to browser,
API, or untrusted clients. Ordinary containers are not perfect isolation:
kernel vulnerabilities, privileged socket access, and host resource abuse remain
possible. Stronger sandboxing requires rootless Docker or gVisor.
