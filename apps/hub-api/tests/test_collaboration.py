"""Repository issue and pull request collaboration API tests."""

from __future__ import annotations

import uuid
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from commitverse_hub.auth.cookies import AuthCookieSettings
from commitverse_hub.auth.csrf import generate_csrf_token
from commitverse_hub.auth.sessions import create_session_record
from commitverse_hub.config import Settings
from commitverse_hub.db.base import Base
from commitverse_hub.db.models import User, UserProfile
from commitverse_hub.db.session import transactional_session
from commitverse_hub.main import create_app
from commitverse_hub.ci.workflows import WorkflowValidationError, parse_workflow_yaml
from commitverse_hub.ai.retrieval import lexical_rank
from commitverse_hub.ci.runtime import ContainerTimeoutError
from commitverse_hub.ai.providers import OllamaProvider
from pathlib import Path


@pytest.fixture
def collaboration_client(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'collaboration.sqlite'}")
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    user_id = uuid.uuid4()
    with transactional_session(factory) as db:
        db.add(User(id=user_id, normalized_email="builder@example.test", password_hash="test-only-placeholder"))
        db.add(UserProfile(user_id=user_id, username="builder", display_name="Builder"))
        _, token = create_session_record(db, user_id, lifetime=timedelta(hours=1))
    settings = Settings(
        environment="testing",
        database_url="postgresql+psycopg://test@localhost/test",
        auth_cookie=AuthCookieSettings(secure=False, max_age_seconds=3600),
        csrf_allowed_origins=("https://hub.example.test",),
        repository_storage_root=(tmp_path / "repositories").resolve(),
    )
    app = create_app(settings, database_engine_factory=lambda _url: engine)
    with TestClient(app) as client:
        client.cookies.set(settings.auth_cookie.name, token)
        yield client, settings, factory, user_id, generate_csrf_token(token)
    engine.dispose()


def _headers(csrf: str) -> dict[str, str]:
    return {"Origin": "https://hub.example.test", "X-CSRF-Token": csrf}


def test_issue_lifecycle_and_comments(collaboration_client):
    client, _settings, _factory, _user_id, csrf = collaboration_client
    created = client.post(
        "/api/v1/repositories",
        headers=_headers(csrf),
        json={"name": "collaboration-demo", "visibility": "private"},
    )
    assert created.status_code == 201
    repository_id = created.json()["id"]

    issue = client.post(
        f"/api/v1/repositories/{repository_id}/issues",
        headers=_headers(csrf),
        json={"title": "Add workflow documentation", "body": "Document the CI contract."},
    )
    assert issue.status_code == 201
    issue_id = issue.json()["id"]
    assert issue.json()["number"] == 1

    comment = client.post(
        f"/api/v1/repositories/{repository_id}/issues/{issue_id}/comments",
        headers=_headers(csrf),
        json={"body": "I can take this."},
    )
    assert comment.status_code == 201

    listed = client.get(f"/api/v1/repositories/{repository_id}/issues")
    assert listed.status_code == 200
    assert listed.json()["total"] == 1

    closed = client.patch(
        f"/api/v1/repositories/{repository_id}/issues/{issue_id}",
        headers=_headers(csrf),
        json={"state": "closed"},
    )
    assert closed.status_code == 200, closed.text
    assert closed.json()["state"] == "closed"


def test_workflow_yaml_validation():
    workflow = parse_workflow_yaml(
        """
name: test
trigger: push
jobs:
  unit:
    steps:
      - run: python -m compileall -q .
"""
    )
    assert workflow["name"] == "test"
    assert workflow["trigger"] == "push"

    with pytest.raises(WorkflowValidationError):
        parse_workflow_yaml("name: test\ntrigger: invalid\njobs: {}\n")


def test_lexical_retrieval_returns_source_locations():
    ranked = lexical_rank(
        {
            "src/main.py": "def authenticate_user():\n    return True\n",
            "README.md": "Documentation only.\n",
        },
        "authenticate_user",
    )
    assert ranked[0]["path"] == "src/main.py"
    assert ranked[0]["matches"] == [
        {"line": 1, "text": "def authenticate_user():"}
    ]


def test_workflow_execution_and_local_ai_task_api(collaboration_client):
    client, _settings, _factory, _user_id, csrf = collaboration_client
    created = client.post(
        "/api/v1/repositories",
        headers=_headers(csrf),
        json={"name": "platform-demo", "visibility": "private"},
    )
    repository_id = created.json()["id"]

    workflow = client.post(
        f"/api/v1/repositories/{repository_id}/workflows",
        headers=_headers(csrf),
        json={
            "yaml": """
name: test
trigger: manual
jobs:
  unit:
    steps:
      - run: python -m compileall -q .
""",
        },
    )
    assert workflow.status_code == 201

    execution = client.post(
        f"/api/v1/repositories/{repository_id}/executions",
        headers=_headers(csrf),
        json={
            "workflow_id": workflow.json()["id"],
            "commit_id": "a" * 40,
        },
    )
    assert execution.status_code == 202

    ai_task = client.post(
        f"/api/v1/repositories/{repository_id}/ai/tasks",
        headers=_headers(csrf),
        json={"kind": "review", "query": "authentication"},
    )
    assert ai_task.status_code == 201
    assert ai_task.json()["provider"] == "deterministic_local"


def test_infrastructure_config_documents_container_bind_and_timeout():
    compose = (Path(__file__).parents[3] / "compose.yaml").read_text(encoding="utf-8")
    assert "--host 0.0.0.0" in compose
    assert "commitverse_workspaces:" in compose
    assert "commitverse_repositories:" in compose
    assert issubclass(ContainerTimeoutError, RuntimeError)


def test_execution_listing_cancellation_and_invalid_push(collaboration_client):
    client, _settings, _factory, _user_id, csrf = collaboration_client
    created = client.post(
        "/api/v1/repositories",
        headers=_headers(csrf),
        json={"name": "platform-observability", "visibility": "private"},
    )
    assert created.status_code == 201
    repository_id = created.json()["id"]

    execution = client.post(
        f"/api/v1/repositories/{repository_id}/executions",
        headers=_headers(csrf),
        json={"commit_id": "a" * 40},
    )
    assert execution.status_code == 202
    execution_id = execution.json()["id"]

    listed = client.get(f"/api/v1/repositories/{repository_id}/executions")
    assert listed.status_code == 200
    assert any(item["id"] == execution_id for item in listed.json())

    cancelled = client.post(
        f"/api/v1/repositories/{repository_id}/executions/{execution_id}/cancel",
        headers=_headers(csrf),
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    invalid_push = client.post(
        f"/api/v1/repositories/{repository_id}/push-events",
        headers=_headers(csrf),
        json={"ref_name": "refs/heads/main", "commit_id": "b" * 40},
    )
    assert invalid_push.status_code == 422


def test_ollama_provider_reports_unavailable_without_fake_success():
    provider = OllamaProvider(
        base_url="http://127.0.0.1:1",
        model="test-model",
        timeout_seconds=0.01,
    )
    with pytest.raises(RuntimeError, match="Ollama provider unavailable"):
        provider.analyze({"README.md": "hello"}, {"query": "hello"})


def test_repository_search_activity_and_index_status(collaboration_client):
    client, _settings, _factory, _user_id, csrf = collaboration_client
    created = client.post(
        "/api/v1/repositories",
        headers=_headers(csrf),
        json={
            "name": "searchable-integration",
            "description": "Engineering search fixture",
            "visibility": "private",
        },
    )
    assert created.status_code == 201
    repository_id = created.json()["id"]

    searched = client.get(
        "/api/v1/repositories/search",
        params={"query": "engineering", "limit": 20, "offset": 0},
    )
    assert searched.status_code == 200
    assert searched.json()["total"] >= 1

    activity = client.get("/api/v1/repositories/activity", params={"limit": 20})
    assert activity.status_code == 200
    assert isinstance(activity.json(), list)

    index_status = client.get(
        f"/api/v1/repositories/{repository_id}/index/status"
    )
    assert index_status.status_code == 200
    assert index_status.json()["repository_id"] == repository_id


def test_publishing_and_merge(collaboration_client):
    client, _, _, me, csrf = collaboration_client
    client.headers.update(_headers(csrf))
    repo = client.post("/api/v1/repositories", json={"name": "editor", "visibility": "private"}).json()
    path = "/api/v1/repositories/" + repo["id"]
    workspace = path + "/workspace"

    def edit(kind, status=200, **fields):
        response = client.post(workspace, json=dict(kind=kind, **fields))
        assert response.status_code == status, response.text
        return response.json()

    initial = edit("readme", branch="main", content="# 世界", expected=None)["commit_id"]
    edit("readme", 409, branch="main", content="stale", expected=None)
    edit("tag", 422, name="../bad", source="main")
    edit("branch", name="docs", source="main")
    tip = edit("readme", branch="docs", content="new", expected=initial)["commit_id"]
    prs = path + "/pull-requests"
    pr = client.post(prs, json=dict(title="Improve", source_branch="docs", target_branch="main"))
    assert pr.status_code == 201, pr.text
    url = prs + "/" + pr.json()["id"]
    assert client.post(url + "/reviews", json={"state": "approved"}).status_code == 201
    assert client.get(url + "/reviews").json()[0]["reviewer_user_id"] == str(me)
    protect = path + "/branches/main/protection"
    assert client.put(protect, json=dict(required_approvals=1, require_pull_request=True,
                                         require_ci_success=False)).status_code == 200
    assert client.post(url + "/merge").status_code == 409
    edit("readme", 409, branch="main", content="bypass", expected=initial)
    assert client.put(protect, json=dict(required_approvals=0, require_pull_request=True,
                                         require_ci_success=False)).status_code == 200
    result = client.post(url + "/merge")
    assert result.status_code == 200, result.text
    assert result.json()["merge_commit_id"] == tip
    edit("tag", name="v1", source="main")
    edit("release", tag="v1", notes="First build")
    edit("release", 409, tag="v1", notes="Duplicate")
    assert client.get(workspace).json()["releases"][0]["commit_id"] == tip
    edit("archive", archived=True)
    edit("tag", 409, name="v2", source="main")
    assert client.post(path + "/issues", json={"title": "blocked"}).status_code == 409
    assert client.get(path + "/blob?path=README.md").json()["content"] == "new"
    edit("archive", archived=False)
    assert client.get(workspace).json()["writable"]


def test_team_scope_and_search(collaboration_client):
    from commitverse_hub.db.models import OrganizationMembership, RepositoryUserPermission
    client, settings, factory, me, csrf = collaboration_client
    client.headers.update(_headers(csrf))
    root = "/api/v1/organizations"
    org = client.post(root, json={"name": "Builders", "slug": "builders"}).json()["id"]
    teams = f"{root}/{org}/teams"
    assert client.post(teams, json=dict(name="ops", action="create")).status_code == 200
    assert client.post(teams, json=dict(name="ops", action="add", user_id=str(me))).status_code == 200
    assert client.get(teams).json() == {"ops": [str(me)]}
    repo = client.post(f"{root}/{org}/repositories", json=dict(name="hidden", visibility="private")).json()["id"]
    other = uuid.uuid4()
    with factory.begin() as db:
        db.add(User(id=other, normalized_email="member@example.test", password_hash="test-only"))
        db.flush()
        db.add(OrganizationMembership(organization_id=uuid.UUID(org), user_id=other, role="member"))
        _, token = create_session_record(db, other, lifetime=timedelta(hours=1))
    client.cookies.set(settings.auth_cookie.name, token)
    client.headers.update(_headers(generate_csrf_token(token)))
    assert client.post(teams, json=dict(name="ops", action="delete")).status_code == 403
    assert client.get("/api/v1/repositories/search?query=hidden").json()["total"] == 0
    path = f"/api/v1/repositories/{repo}"
    assert client.get(path + "/workspace").status_code == 404
    with factory.begin() as db:
        db.add(RepositoryUserPermission(repository_id=uuid.UUID(repo), user_id=other, granted_by=me, role="reader"))
    assert not client.get(path + "/workspace").json()["writable"]
    assert client.post(path + "/workspace", json=dict(kind="archive", archived=True)).status_code == 403
    assert client.post(path + "/executions", json=dict(commit_id="a"*40)).status_code == 403


def test_diff_separates_changes_without_final_newlines():
    from commitverse_hub.repositories.browse import _unified_patch
    patch = _unified_patch("README.md", b"old", b"new")
    assert "\n-old\n" in patch and "\n+new\n" in patch
    assert patch.count("No newline at end of file") == 2
