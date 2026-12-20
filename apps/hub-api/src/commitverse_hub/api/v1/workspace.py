"""Organization rosters and authorized repository publishing."""
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from commitverse_core.refs import ReferenceError, ReferenceExpectationError
from commitverse_hub.api.v1.auth import get_authenticated_user, require_authenticated_csrf
from commitverse_hub.api.v1.collaboration import ReviewResponse, _error, _factory
from commitverse_hub.collaboration.service import CollaborationConflictError, _authorize_write
from commitverse_hub.db.models import (
    AuditEvent, Organization, OrganizationMembership, PullRequest, PullRequestReview,
    Release, Repository, Team, TeamMember, User,
)
from commitverse_hub.errors.handlers import HubApplicationError
from commitverse_hub.repositories.publishing import publish
from commitverse_hub.repositories.service import (
    RepositoryNotFoundError, RepositoryPermissionError, RepositoryOperationError,
    _lock_repository_for_permission_manager, get_repository_for_access,
)
from commitverse_hub.repositories.storage import RepositoryStorageError

router = APIRouter(tags=["workspace"])
Actor = Annotated[User, Depends(get_authenticated_user)]
csrf = [Depends(require_authenticated_csrf)]
Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9-]{0,62}$")]
RefName = Annotated[str, StringConstraints(min_length=1, max_length=255)]
Offset = Annotated[int, Query(ge=0, le=1_000_000)]


class TeamChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Slug
    action: Literal["create", "delete", "add", "remove"]
    user_id: UUID | None = None


def check_member(db, organization_id: UUID, actor: UUID, *, manage: bool) -> None:
    organization = db.get(Organization, organization_id, with_for_update=manage)
    member = db.get(OrganizationMembership, (organization_id, actor))
    if not member or not organization or organization.state != "active":
        raise HubApplicationError(404, "organization_not_found", "Organization not found.")
    if manage and member.role not in {"owner", "admin"}:
        raise HubApplicationError(403, "permission_denied", "Manager access required.")


@router.get("/organizations/{organization_id}/teams")
def teams(organization_id: UUID, request: Request, user: Actor, offset: Offset = 0) -> dict[str, list[UUID]]:
    with _factory(request)() as db:
        check_member(db, organization_id, user.id, manage=False)
        names = db.scalars(select(Team.name).where(Team.organization_id == organization_id)
                           .order_by(Team.name).offset(offset).limit(50))
        result = {name: [] for name in names}
        members = db.scalars(select(TeamMember).where(
            TeamMember.organization_id == organization_id, TeamMember.team.in_(result.keys())
        ).order_by(TeamMember.user_id))
        for member in members:
            result[member.team].append(member.user_id)
        return result


@router.post("/organizations/{organization_id}/teams", dependencies=csrf)
def edit_team(organization_id: UUID, change: TeamChange, request: Request, user: Actor) -> dict[str, str]:
    with _factory(request).begin() as db:
        check_member(db, organization_id, user.id, manage=True)
        key = (organization_id, change.name)
        team = db.get(Team, key)
        if change.action == "create":
            if team:
                raise HubApplicationError(409, "duplicate_team", "This team already exists.")
            db.add(Team(organization_id=organization_id, name=change.name))
        elif not team:
            raise HubApplicationError(404, "missing_team", "Team not found.")
        elif change.action == "delete":
            db.delete(team)
        else:
            if not change.user_id or not db.get(OrganizationMembership, (organization_id, change.user_id)):
                raise HubApplicationError(404, "missing_member", "Choose an organization member.")
            membership = db.get(TeamMember, (*key, change.user_id))
            if change.action == "add" and not membership:
                db.add(TeamMember(organization_id=organization_id, team=change.name, user_id=change.user_id))
            elif change.action == "remove" and membership:
                db.delete(membership)
        return {"name": change.name}


class ReleaseView(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    tag: str
    notes: str
    commit_id: str
    created_at: datetime


class Workspace(BaseModel):
    archived: bool
    writable: bool
    releases: list[ReleaseView]


def accessible(request: Request, repository_id: UUID, user: User) -> Repository:
    try:
        return get_repository_for_access(_factory(request), repository_id, user.id)
    except (RepositoryNotFoundError, RepositoryOperationError) as exc:
        raise _error(exc) from exc


@router.get("/repositories/{repository_id}/workspace")
def workspace(repository_id: UUID, request: Request, user: Actor, offset: Offset = 0) -> Workspace:
    repo = accessible(request, repository_id, user)
    with _factory(request)() as db:
        try:
            _authorize_write(db, repo, user.id)
            writable = True
        except (RepositoryPermissionError, CollaborationConflictError):
            writable = False
        releases = db.scalars(select(Release).where(Release.repository_id == repository_id)
                              .order_by(Release.created_at.desc(), Release.tag).offset(offset).limit(50))
        return Workspace(archived=repo.archived, writable=writable, releases=list(releases))


class Edit(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Archive(Edit):
    kind: Literal["archive"]
    archived: bool


class Readme(Edit):
    kind: Literal["readme"]
    branch: RefName
    expected: str | None = Field(pattern="^[a-f0-9]{40}$")
    content: str = Field(min_length=1, max_length=65536)


class NewRef(Edit):
    kind: Literal["branch", "tag"]
    name: RefName
    source: RefName


class PublishRelease(Edit):
    kind: Literal["release"]
    tag: RefName
    notes: str = Field(min_length=1, max_length=10000, pattern=r"\S")


@router.post("/repositories/{repository_id}/workspace", dependencies=csrf)
def edit_workspace(repository_id: UUID, request: Request, user: Actor,
                   change: Annotated[Archive | Readme | NewRef | PublishRelease, Field(discriminator="kind")]) -> dict[str, str | None]:
    accessible(request, repository_id, user)
    try:
        with _factory(request).begin() as db:
            target = None
            if isinstance(change, Archive):
                repo = _lock_repository_for_permission_manager(db, repository_id, user.id)
                repo.archived = change.archived
            else:
                repo = db.get(Repository, repository_id, with_for_update=True)
                if repo is None:
                    raise RepositoryNotFoundError("Repository not found.")
                _authorize_write(db, repo, user.id)
                target = publish(db, request.app.state.settings.repository_storage_root, repo, user.id, change)
            action = "restore" if isinstance(change, Archive) and not change.archived else change.kind
            db.add(AuditEvent(actor_user_id=user.id, action=f"repository.{action}",
                              target_type="repository", target_id=str(repository_id)))
            return {"commit_id": target}
    except (RepositoryNotFoundError, RepositoryOperationError, RepositoryPermissionError,
            CollaborationConflictError) as exc:
        raise _error(exc) from exc
    except (IntegrityError, ReferenceExpectationError) as exc:
        raise HubApplicationError(409, "conflict", "Already published or changed. Refresh and retry.") from exc
    except (ReferenceError, ValueError) as exc:
        raise HubApplicationError(422, "invalid_edit", "Check the ref name, branch and file changes.") from exc
    except (RepositoryStorageError, OSError) as exc:
        raise HubApplicationError(503, "storage_error", "Repository storage unavailable.") from exc


@router.get("/repositories/{repository_id}/pull-requests/{pull_request_id}/reviews")
def reviews(repository_id: UUID, pull_request_id: UUID, request: Request, user: Actor,
            offset: Offset = 0) -> list[ReviewResponse]:
    accessible(request, repository_id, user)
    with _factory(request)() as db:
        rows = db.scalars(select(PullRequestReview).join(PullRequest).where(
            PullRequest.repository_id == repository_id, PullRequest.id == pull_request_id
        ).order_by(PullRequestReview.created_at.desc(), PullRequestReview.id).offset(offset).limit(50))
        return [ReviewResponse.from_review(row) for row in rows]
