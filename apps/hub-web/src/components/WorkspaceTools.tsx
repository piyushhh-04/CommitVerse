import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { conversation, teamApi, workspaceApi, type Change, type Reply } from "../api/workspace";
import { getRepositoryRefs, getRepositoryBlob, getRepositoryTree } from "../api/browse";
import { protectedQueryKey } from "../app/protectedQueryCache";

function values(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  return {
    body: String(data.get("body") ?? ""),
    name: String(data.get("name") ?? ""),
    member: String(data.get("member") ?? ""),
    content: String(data.get("content") ?? ""),
    state: String(data.get("state") ?? ""),
    tag: String(data.get("tag") ?? ""),
    notes: String(data.get("notes") ?? ""),
  };
}

export function Pages({
  offset,
  setOffset,
  count,
}: {
  offset: number;
  setOffset: (n: number) => void;
  count: number;
}) {
  if (!offset && count < 50) return null;
  return (
    <nav className="repository-pagination">
      <button type="button" disabled={!offset} onClick={() => setOffset(offset - 50)}>
        Previous
      </button>
      <button type="button" disabled={count < 50} onClick={() => setOffset(offset + 50)}>
        Next
      </button>
    </nav>
  );
}

export function Teams({
  userId,
  organizationId,
  members,
  manage,
}: {
  userId: string;
  organizationId: string;
  members: string[];
  manage: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const api = teamApi(organizationId);
  const teams = useQuery({
    queryKey: protectedQueryKey(userId, "teams", organizationId, offset),
    queryFn: () => api.load(offset),
    enabled: open,
  });
  const edit = useMutation({ mutationFn: api.edit, onSuccess: () => teams.refetch() });
  const rows = Object.entries(teams.data ?? {});
  return (
    <details className="cv-tools" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary id="organization-teams">Teams</summary>
      <p>Group organization members. Team membership grants no repository access.</p>
      {teams.isLoading && <p role="status">Loading teams…</p>}
      {teams.error && <button onClick={() => void teams.refetch()}>Retry loading teams</button>}
      <fieldset disabled={edit.isPending}>
        {manage && (
          <form
            onSubmit={(e) => {
              const form = e.currentTarget;
              edit.mutate(
                { action: "create", name: values(e).name },
                { onSuccess: () => form.reset() },
              );
            }}
          >
            <label className="repository-field">
              Team name
              <input
                name="name"
                required
                pattern="[a-z0-9][a-z0-9\-]*"
                placeholder="platform"
                maxLength={63}
              />
            </label>
            <button className="repository-primary-action">Create team</button>
          </form>
        )}
        {teams.data && !rows.length && <p>No teams on this page.</p>}
        {rows.map(([name, ids]) => (
          <section key={name}>
            <h3>
              {name} · {ids.length}
            </h3>
            {ids.map((id) => (
              <div key={id} className="team-member">
                <code>{id === userId ? "You" : id}</code>{" "}
                {manage && (
                  <button
                    type="button"
                    onClick={() => edit.mutate({ action: "remove", name, user_id: id })}
                  >
                    Remove from {name}
                  </button>
                )}
              </div>
            ))}
            {manage && (
              <form
                onSubmit={(e) => edit.mutate({ action: "add", name, user_id: values(e).member })}
              >
                <label>
                  Member from current page
                  <select name="member" required defaultValue="">
                    <option value="">Choose member</option>
                    {members
                      .filter((id) => !ids.includes(id))
                      .map((id) => (
                        <option key={id} value={id}>
                          {id === userId ? "You" : id}
                        </option>
                      ))}
                  </select>
                </label>
                <button>Add to {name}</button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Delete team " + name + " and its roster?"))
                      edit.mutate({ action: "delete", name });
                  }}
                >
                  Delete team
                </button>
              </form>
            )}
          </section>
        ))}
      </fieldset>
      <Pages offset={offset} setOffset={setOffset} count={rows.length} />
      {edit.error && <p role="alert">{edit.error.message}</p>}
      {edit.isSuccess && <p role="status">Team updated.</p>}
    </details>
  );
}

type Props = { repositoryId: string; userId: string };
export function Thread({
  repositoryId,
  userId,
  id,
  review = false,
  writable,
}: Props & { id: string; review?: boolean; writable: boolean }) {
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const api = conversation(repositoryId, id, review);
  const messages = useQuery({
    queryKey: protectedQueryKey(userId, "conversation", repositoryId, id, review, offset),
    queryFn: () => api.load(offset),
    enabled: open,
  });
  const send = useMutation({ mutationFn: api.send, onSuccess: () => messages.refetch() });
  return (
    <details className="cv-tools" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{review ? "Reviews" : "Comments"}</summary>
      {messages.isLoading && <p role="status">Loading discussion…</p>}
      {messages.error && <button onClick={() => void messages.refetch()}>Retry discussion</button>}
      {messages.data?.length === 0 && <p>Start the discussion.</p>}
      {messages.data?.map((message) => (
        <article key={message.id}>
          <strong>
            {(message.author_user_id ?? message.reviewer_user_id)?.slice(0, 8)}{" "}
            {message.state?.replaceAll("_", " ")}
          </strong>
          <p>{message.body}</p>
        </article>
      ))}
      {writable && (
        <form
          onSubmit={(e) => {
            const form = e.currentTarget;
            const { state, body } = values(e);
            send.mutate(
              { body, ...(review ? { state: state as Reply["state"] } : {}) },
              { onSuccess: () => form.reset() },
            );
          }}
        >
          {review && (
            <label>
              Decision
              <select name="state">
                <option value="approved">Approve</option>
                <option value="changes_requested">Request changes</option>
                <option value="dismissed">Withdraw approval</option>
              </select>
            </label>
          )}
          <label className="repository-field">
            {review ? "Review notes" : "Comment"}
            <textarea name="body" maxLength={10000} required />
          </label>
          <button disabled={send.isPending}>{review ? "Submit review" : "Post comment"}</button>
        </form>
      )}
      <Pages offset={offset} setOffset={setOffset} count={messages.data?.length ?? 0} />
      {send.error && <p role="alert">{send.error.message}</p>}
    </details>
  );
}

function Readme({
  repositoryId,
  userId,
  branch,
  tip,
  save,
}: Props & { branch: string; tip: string | null; save: (change: Change) => void }) {
  const file = useQuery({
    queryKey: protectedQueryKey(userId, "editor", repositoryId, branch, tip),
    queryFn: async () => {
      if (!tip) return "";
      const options = { ref: "refs/heads/" + branch };
      const tree = await getRepositoryTree(repositoryId, "", options);
      if (tree.commit_id !== tip) throw new Error("Branch changed. Refresh before editing.");
      if (!tree.entries.some((entry) => entry.name === "README.md")) return "";
      const blob = await getRepositoryBlob(repositoryId, "README.md", options);
      if (blob.content === null || blob.commit_id !== tip || blob.content.length > 65536)
        throw new Error("This version cannot be edited here.");
      return blob.content;
    },
  });
  if (file.error) return <p role="alert">{file.error.message}</p>;
  if (file.isPending) return <p role="status">Loading README…</p>;
  return (
    <form
      onSubmit={(e) => save({ kind: "readme", branch, expected: tip, content: values(e).content })}
    >
      <label className="repository-field">
        README.md
        <textarea
          name="content"
          required
          rows={6}
          maxLength={65536}
          defaultValue={file.data}
          placeholder="# Project overview"
        />
      </label>
      <button className="repository-primary-action">Commit to {branch}</button>
    </form>
  );
}

export function Publishing({ repositoryId, userId, manage = true }: Props & { manage?: boolean }) {
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const [branch, setBranch] = useState("");
  const [mode, setMode] = useState("readme");
  const api = workspaceApi(repositoryId);
  const client = useQueryClient();
  const key = protectedQueryKey(userId, "workspace", repositoryId);
  const workspace = useQuery({
    queryKey: [...key, offset],
    queryFn: () => api.load(offset),
    enabled: open,
  });
  const refs = useQuery({
    queryKey: protectedQueryKey(userId, "repository-browse", repositoryId, "refs"),
    queryFn: () => getRepositoryRefs(repositoryId),
    enabled: open,
  });
  const edit = useMutation({
    mutationFn: api.edit,
    onSuccess: async () => {
      await Promise.all(
        [
          key,
          protectedQueryKey(userId, "repository-browse", repositoryId),
          protectedQueryKey(userId, "repositories", repositoryId),
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      );
    },
  });
  const branches = refs.data?.refs.filter((r) => r.kind === "branch") ?? [];
  const tags = refs.data?.refs.filter((r) => r.kind === "tag") ?? [];
  const active =
    branches.find((r) => r.name === branch) ?? branches.find((r) => r.current) ?? branches[0];
  const source = active?.name ?? "main";
  const data = workspace.data;
  return (
    <details className="cv-tools" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Branches, tags and releases{data?.archived ? " · Archived" : ""}</summary>
      {workspace.isLoading && <p role="status">Loading publishing tools…</p>}
      {(workspace.error || refs.error) && (
        <button
          onClick={() => {
            void workspace.refetch();
            void refs.refetch();
          }}
        >
          Retry publishing tools
        </button>
      )}
      {data && (
        <fieldset disabled={edit.isPending}>
          {data.writable && refs.data && (
            <>
              {active ? (
                <label>
                  Source branch
                  <select
                    value={source}
                    onChange={(e) => {
                      setBranch(e.target.value);
                      edit.reset();
                    }}
                  >
                    {branches.map((r) => (
                      <option key={r.ref}>{r.name}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <p>Start the main branch with a README.</p>
              )}
              {active && (
                <div className="cv-modes">
                  {["readme", "branch", "tag", "release"].map((value) => (
                    <button
                      type="button"
                      key={value}
                      aria-pressed={mode === value}
                      onClick={() => {
                        setMode(value);
                        edit.reset();
                      }}
                    >
                      {value === "readme" ? "Edit README" : "New " + value}
                    </button>
                  ))}
                </div>
              )}
              {mode === "readme" ? (
                <Readme
                  key={source + active?.object_id}
                  repositoryId={repositoryId}
                  userId={userId}
                  branch={source}
                  tip={active?.object_id ?? null}
                  save={edit.mutate}
                />
              ) : mode === "release" ? (
                tags.length ? (
                  <form
                    onSubmit={(e) => {
                      const { tag, notes } = values(e);
                      edit.mutate({ kind: "release", tag, notes });
                    }}
                  >
                    <label>
                      Release tag
                      <select name="tag">
                        {tags.map((t) => (
                          <option key={t.ref}>{t.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="repository-field">
                      Release notes
                      <textarea name="notes" maxLength={10000} required />
                    </label>
                    <button>Publish release</button>
                  </form>
                ) : (
                  <p>Create a tag before publishing a release.</p>
                )
              ) : (
                <form
                  key={mode}
                  onSubmit={(e) =>
                    edit.mutate({
                      kind: mode === "tag" ? "tag" : "branch",
                      source,
                      name: values(e).name,
                    })
                  }
                >
                  <label className="repository-field">
                    {mode === "tag" ? "Tag name" : "Branch name"}
                    <input name="name" maxLength={255} required />
                  </label>
                  <button>Create {mode}</button>
                </form>
              )}
            </>
          )}
          {edit.error && <p role="alert">{edit.error.message}</p>}
          {edit.isSuccess && <p role="status">Saved. {edit.data?.commit_id?.slice(0, 10)}</p>}
          <h3>Releases</h3>
          {!data.releases.length && <p>No releases on this page.</p>}
          {data.releases.map((r) => (
            <article key={r.tag}>
              <strong>{r.tag}</strong> · <code>{r.commit_id.slice(0, 10)}</code>
              <p>{r.notes}</p>
            </article>
          ))}
          <Pages offset={offset} setOffset={setOffset} count={data.releases.length} />
          {manage && (
            <button
              type="button"
              onClick={() => {
                if (
                  data.archived ||
                  window.confirm(
                    "Archive this repository? Content and discussions become read-only.",
                  )
                )
                  edit.mutate({ kind: "archive", archived: !data.archived });
              }}
            >
              {data.archived ? "Restore repository" : "Archive repository"}
            </button>
          )}
        </fieldset>
      )}
    </details>
  );
}
