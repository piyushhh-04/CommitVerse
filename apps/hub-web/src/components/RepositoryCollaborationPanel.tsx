import { workspaceApi } from "../api/workspace";
import { Pages, Thread } from "./WorkspaceTools";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  closeIssue,
  createIssue,
  createPullRequest,
  listIssues,
  listPullRequests,
  mergePullRequest,
  cancelExecution,
  createAITask,
  listExecutions,
  getIndexStatus,
  type AITask,
} from "../api/collaboration";
import { protectedQueryKey } from "../app/protectedQueryCache";

interface Props {
  repositoryId: string;
  userId: string;
}

export function RepositoryCollaborationPanel({ repositoryId, userId }: Props) {
  const queryClient = useQueryClient();
  const [issueTitle, setIssueTitle] = useState("");
  const [issueBody, setIssueBody] = useState("");
  const [prTitle, setPrTitle] = useState("");
  const [sourceBranch, setSourceBranch] = useState("");
  const [targetBranch, setTargetBranch] = useState("main");
  const [aiQuery, setAiQuery] = useState("");
  const [aiResult, setAiResult] = useState<AITask | null>(null);
  const prefix = protectedQueryKey(userId, "repositories", repositoryId, "collaboration");

  const access = useQuery({
    queryKey: protectedQueryKey(userId, "workspace", repositoryId, 0),
    queryFn: () => workspaceApi(repositoryId).load(0),
  });
  const writable = access.data?.writable === true;
  const [history, setHistory] = useState(false);
  const [issueOffset, setIssueOffset] = useState(0);
  const [prOffset, setPrOffset] = useState(0);
  const filter = history ? "all" : "open";
  const issuesQuery = useQuery({
    queryKey: [...prefix, "issues", filter, issueOffset],
    queryFn: () => listIssues(repositoryId, filter, issueOffset),
  });
  const pullRequestsQuery = useQuery({
    queryKey: [...prefix, "pull-requests", filter, prOffset],
    queryFn: () => listPullRequests(repositoryId, filter, prOffset),
  });
  const executionsQuery = useQuery({
    queryKey: [...prefix, "executions"],
    queryFn: () => listExecutions(repositoryId),
    refetchInterval: (query) =>
      query.state.data?.some((job) =>
        ["pending", "running", "starting", "scheduled"].includes(job.status),
      )
        ? 3000
        : false,
  });
  const indexQuery = useQuery({
    queryKey: [...prefix, "index-status"],
    queryFn: () => getIndexStatus(repositoryId),
  });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: prefix });
    void queryClient.invalidateQueries({
      queryKey: protectedQueryKey(userId, "repository-browse", repositoryId),
    });
  };
  const issueMutation = useMutation({
    mutationKey: [...prefix, "issue-create"],
    mutationFn: () => createIssue(repositoryId, issueTitle, issueBody || null),
    onSuccess: () => {
      setIssueTitle("");
      setIssueBody("");
      refresh();
    },
  });
  const closeMutation = useMutation({
    mutationKey: [...prefix, "issue-close"],
    mutationFn: (issueId: string) => closeIssue(repositoryId, issueId),
    onSuccess: refresh,
  });
  const prMutation = useMutation({
    mutationKey: [...prefix, "pull-request-create"],
    mutationFn: () => createPullRequest(repositoryId, prTitle, null, sourceBranch, targetBranch),
    onSuccess: () => {
      setPrTitle("");
      setSourceBranch("");
      refresh();
    },
  });
  const mergeMutation = useMutation({
    mutationKey: [...prefix, "pull-request-merge"],
    mutationFn: (pullRequestId: string) => mergePullRequest(repositoryId, pullRequestId),
    onSuccess: refresh,
  });
  const cancelExecutionMutation = useMutation({
    mutationKey: [...prefix, "execution-cancel"],
    mutationFn: (executionId: string) => cancelExecution(repositoryId, executionId),
    onSuccess: refresh,
  });
  const aiMutation = useMutation({
    mutationKey: [...prefix, "ai-task"],
    mutationFn: () => createAITask(repositoryId, "repository-query", aiQuery),
    onSuccess: (task) => {
      setAiResult(task ?? null);
    },
  });

  function submitIssue(event: FormEvent) {
    event.preventDefault();
    issueMutation.mutate();
  }

  function submitPullRequest(event: FormEvent) {
    event.preventDefault();
    prMutation.mutate();
  }

  function submitAI(event: FormEvent) {
    event.preventDefault();
    aiMutation.mutate();
  }

  return (
    <section className="repository-form-section" aria-labelledby="repository-collaboration-title">
      <div className="repository-section-heading">
        <h2 id="repository-collaboration-title">Issues and pull requests</h2>
        <p>Create persistent engineering work and propose real branch merges.</p>
      </div>
      {[
        issuesQuery,
        pullRequestsQuery,
        executionsQuery,
        issueMutation,
        prMutation,
        closeMutation,
        cancelExecutionMutation,
      ].map((query, i) =>
        query.error ? (
          <p key={i} role="alert">
            {query.error.message}
          </p>
        ) : null,
      )}
      {indexQuery.data ? (
        <p className="repository-state">
          Repository index: {indexQuery.data.indexed_files} text files ·{" "}
          {indexQuery.data.python_files} Python files · {indexQuery.data.total_text_bytes} bytes
        </p>
      ) : indexQuery.isError ? (
        <p className="repository-state-error" role="alert">
          Repository index status could not be loaded.
        </p>
      ) : (
        <p className="repository-state" role="status">
          Loading repository index status…
        </p>
      )}
      {access.error && <button onClick={() => void access.refetch()}>Retry access check</button>}
      {access.data && !writable && <p>{access.data.archived ? "Archived" : "Read-only access"}</p>}
      <label>
        <input
          type="checkbox"
          checked={history}
          onChange={(e) => {
            setHistory(e.target.checked);
            setIssueOffset(0);
            setPrOffset(0);
          }}
        />{" "}
        Include closed issues and merged pull requests
      </label>
      {writable && (
        <form className="repository-form" onSubmit={submitIssue}>
          <label className="repository-field">
            Issue title
            <input
              value={issueTitle}
              onChange={(event) => setIssueTitle(event.target.value)}
              required
            />
          </label>
          <label className="repository-field">
            Description
            <textarea value={issueBody} onChange={(event) => setIssueBody(event.target.value)} />
          </label>
          <button
            className="repository-primary-action"
            type="submit"
            disabled={issueMutation.isPending || !issueTitle.trim()}
          >
            {issueMutation.isPending ? "Creating…" : "Create issue"}
          </button>
        </form>
      )}
      {issuesQuery.isPending ? (
        <p>Loading issues…</p>
      ) : issuesQuery.error ? null : issuesQuery.data?.items.length ? (
        <ul className="repository-list" aria-label={history ? "All issues" : "Open issues"}>
          {issuesQuery.data.items.map((issue) => (
            <li key={issue.id}>
              <strong>
                #{issue.number} {issue.title}
              </strong>
              {issue.body ? <p>{issue.body}</p> : null}
              <Thread
                repositoryId={repositoryId}
                userId={userId}
                id={issue.id}
                writable={writable}
              />
              {writable && issue.state === "open" ? (
                <button
                  className="repository-secondary-action"
                  type="button"
                  onClick={() => closeMutation.mutate(issue.id)}
                >
                  Close issue
                </button>
              ) : (
                <span>{issue.state}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="repository-state">{history ? "No issues." : "No open issues."}</p>
      )}
      <Pages
        offset={issueOffset}
        setOffset={setIssueOffset}
        count={issuesQuery.data?.items.length ?? 0}
      />
      {writable && (
        <form className="repository-form" onSubmit={submitPullRequest}>
          <label className="repository-field">
            Pull request title
            <input value={prTitle} onChange={(event) => setPrTitle(event.target.value)} required />
          </label>
          <label className="repository-field">
            Source branch
            <input
              value={sourceBranch}
              onChange={(event) => setSourceBranch(event.target.value)}
              required
            />
          </label>
          <label className="repository-field">
            Target branch
            <input
              value={targetBranch}
              onChange={(event) => setTargetBranch(event.target.value)}
              required
            />
          </label>
          <button
            className="repository-primary-action"
            type="submit"
            disabled={prMutation.isPending || !prTitle.trim() || !sourceBranch.trim()}
          >
            {prMutation.isPending ? "Creating…" : "Create pull request"}
          </button>
        </form>
      )}
      {pullRequestsQuery.isPending ? (
        <p>Loading pull requests…</p>
      ) : pullRequestsQuery.error ? null : pullRequestsQuery.data?.length ? (
        <ul
          className="repository-list"
          aria-label={history ? "All pull requests" : "Open pull requests"}
        >
          {pullRequestsQuery.data.map((pullRequest) => (
            <li key={pullRequest.id}>
              <strong>
                #{pullRequest.number} {pullRequest.title}
              </strong>
              <p>
                {pullRequest.source_branch} → {pullRequest.target_branch}
              </p>
              <Thread
                repositoryId={repositoryId}
                userId={userId}
                id={pullRequest.id}
                review
                writable={writable && pullRequest.state === "open"}
              />
              {writable && pullRequest.state === "open" ? (
                <button
                  className="repository-primary-action"
                  type="button"
                  disabled={mergeMutation.isPending}
                  onClick={() => mergeMutation.mutate(pullRequest.id)}
                >
                  {mergeMutation.isPending ? "Merging…" : "Merge pull request"}
                </button>
              ) : (
                <span>{pullRequest.state}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="repository-state">
          {history ? "No pull requests." : "No open pull requests."}
        </p>
      )}
      <Pages
        offset={prOffset}
        setOffset={setPrOffset}
        count={pullRequestsQuery.data?.length ?? 0}
      />
      <div className="repository-section-heading">
        <h2>Workflow runs</h2>
      </div>
      {executionsQuery.isPending ? (
        <p role="status" className="repository-state">
          Loading workflow runs…
        </p>
      ) : executionsQuery.isError ? null : executionsQuery.data?.length ? (
        <ul className="repository-list" aria-label="Workflow executions">
          {executionsQuery.data.map((execution) => (
            <li key={execution.id}>
              <strong>{execution.status}</strong>
              <p>
                {execution.trigger_type} · {execution.commit_id.slice(0, 12)}
              </p>
              {execution.error_message ? <p>{execution.error_message}</p> : null}
              {writable &&
              ["pending", "scheduled", "starting", "running"].includes(execution.status) ? (
                <button type="button" onClick={() => cancelExecutionMutation.mutate(execution.id)}>
                  Cancel run
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="repository-state">No workflow executions.</p>
      )}
      {writable && (
        <>
          {" "}
          <div className="repository-section-heading">
            <h2>Evidence-grounded query</h2>
          </div>
          <form className="repository-form" onSubmit={submitAI}>
            <label className="repository-field">
              Question
              <input
                value={aiQuery}
                onChange={(event) => setAiQuery(event.target.value)}
                required
              />
            </label>
            <button
              className="repository-primary-action"
              type="submit"
              disabled={aiMutation.isPending || !aiQuery.trim()}
            >
              {aiMutation.isPending ? "Analyzing…" : "Run local analysis"}
            </button>
          </form>
          {aiMutation.error ? (
            <p className="repository-state-error" role="alert">
              {aiMutation.error instanceof Error
                ? aiMutation.error.message
                : "AI analysis could not run."}
            </p>
          ) : null}
          {aiResult?.output_data ? (
            <pre className="repository-state" aria-label="AI analysis result">
              {typeof aiResult.output_data.summary === "string"
                ? aiResult.output_data.summary
                : JSON.stringify(aiResult.output_data, null, 2)}
            </pre>
          ) : null}
        </>
      )}{" "}
      {mergeMutation.error ? (
        <p className="repository-state-error" role="alert">
          {mergeMutation.error instanceof Error
            ? mergeMutation.error.message
            : "Merge could not be completed."}
        </p>
      ) : null}
    </section>
  );
}
