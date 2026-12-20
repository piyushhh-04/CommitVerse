"""Apply repository policy before calling Core. Never accept client paths."""
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from commitverse_core.publishing import commit_readme
from commitverse_core.refs import branch_ref_name, compare_and_swap_ref, read_ref, resolve_branch
from commitverse_core.repository import discover_repository
from commitverse_hub.collaboration.service import actor_identity, CollaborationConflictError
from commitverse_hub.db.models import BranchProtection, Release, Repository
from commitverse_hub.repositories.storage import verified_path


def publish(db: Session, root, repo: Repository, actor: UUID, change) -> str:
    core = discover_repository(verified_path(root, repo.storage_key))
    if change.kind == "release":
        target = read_ref(core, f"refs/tags/{change.tag}")
        db.add(Release(repository_id=repo.id, tag=change.tag, commit_id=target,
                       author_id=actor, notes=change.notes))
        return target
    if change.kind == "readme":
        protection = db.scalar(select(BranchProtection).where(
            BranchProtection.repository_id == repo.id,
            BranchProtection.branch_name == change.branch,
        ))
        if protection and (protection.require_pull_request or protection.required_approvals
                           or protection.require_ci_success):
            raise CollaborationConflictError("Use a pull request for this protected branch.")
        if change.expected is None and change.branch != "main":
            raise ValueError("Start with main.")
        if change.expected and resolve_branch(core, change.branch) != change.expected:
            raise CollaborationConflictError("The branch changed. Reload before editing.")
        return commit_readme(core, change.branch, change.expected, change.content, actor_identity(actor))
    target = resolve_branch(core, change.source)
    ref = branch_ref_name(change.name) if change.kind == "branch" else f"refs/tags/{change.name}"
    compare_and_swap_ref(core, ref, None, target)
    return target
