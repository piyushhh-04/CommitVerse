# CommitVerse contributor guide

- Check git status and preserve local changes. Read [context](PROJECT_CONTEXT.md), [product](PRODUCT.md), [design](DESIGN.md) and [verification checkpoint](docs/engineering/STATUS.md) before changing workflows. Update the checkpoint with evidence and open risks.
- Follow the [zero-cost policy](docs/infrastructure/zero-cost-policy.md). Local only. Never activate billing, provision services, deploy, expose secrets, or commit .env, logs, browser traces or repository storage.
- Core implements Git internals in standard-library Python. Preserve loose object and index formats. Use checked, atomic ref updates. Never discard dirty work. Hub owns HTTP, permissions and PostgreSQL metadata. Keep objects on disk and derive paths from server keys. Check tenant, role, lifecycle and CSRF at mutation time.
- Use the root virtual environment, package manifests and locked npm dependencies. See [development](docs/DEVELOPMENT.md). Run Python tests including disposable PostgreSQL, frontend checks, build and both Playwright suites. Inspect narrow and wide screens in both themes.
- Use synthetic fixtures only. Never run destructive migrations on real data. Inspect staged changes and secrets before authorized Git delivery. No history rewrites or force pushes.
