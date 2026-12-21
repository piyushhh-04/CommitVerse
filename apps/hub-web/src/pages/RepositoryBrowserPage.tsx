import { RepositoryNav } from "../components/RepositoryNav";
import { ThemeToggle } from "../theme/ThemeProvider";
import { RepositoryCollaborationPanel } from "../components/RepositoryCollaborationPanel";
import { Publishing } from "../components/WorkspaceTools";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { RepositoryBrowsePanel } from "../components/RepositoryBrowsePanel";

export function PublicRepositoryPage() {
  const { repositoryId = "" } = useParams();

  return (
    <main className="repository-page repository-detail-page">
      <div className="public-bar">
        <Link className="brand" to="/">
          <span className="brand-mark" aria-hidden="true" /> CommitVerse
        </Link>
        <ThemeToggle />
      </div>
      <header className="repository-detail-header">
        <div>
          <h1 id="foundation-title" tabIndex={-1}>
            Repository contents
          </h1>
          <p className="repository-detail-description">
            Repository ID: <code>{repositoryId}</code>
          </p>
        </div>
        <Link className="repository-secondary-action" to="/login">
          Sign in to your workspace
        </Link>
      </header>
      <p className="repository-visibility-note">
        This view uses anonymous, read-only API requests. Sign in to edit projects you have access
        to.
      </p>
      <RepositoryBrowsePanel repositoryId={repositoryId} userId="" anonymous />
    </main>
  );
}

export function AuthenticatedRepositoryBrowserPage() {
  const { repositoryId = "" } = useParams();
  const auth = useAuth();
  const userId = auth.status === "authenticated" ? auth.user.id : "";

  if (!userId) return null;

  return (
    <main className="repository-page repository-detail-page">
      <Link className="repository-back-link" to="/app">
        <span aria-hidden="true">←</span> Workspace
      </Link>
      <header className="repository-detail-header">
        <div>
          <h1 id="foundation-title" tabIndex={-1}>
            Repository contents
          </h1>
          <p className="repository-detail-description">
            Repository ID: <code>{repositoryId}</code>
          </p>
        </div>
      </header>
      <RepositoryNav />
      <Publishing key={repositoryId} repositoryId={repositoryId} userId={userId} manage={false} />
      <RepositoryBrowsePanel repositoryId={repositoryId} userId={userId} />
      <RepositoryCollaborationPanel
        key={"discussion" + repositoryId}
        repositoryId={repositoryId}
        userId={userId}
      />
    </main>
  );
}
