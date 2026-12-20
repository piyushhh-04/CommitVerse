import { apiClient } from "./client";

export type Change =
  | { kind: "archive"; archived: boolean }
  | { kind: "readme"; branch: string; expected: string | null; content: string }
  | { kind: "branch" | "tag"; source: string; name: string }
  | { kind: "release"; tag: string; notes: string };

type Workspace = {
  archived: boolean;
  writable: boolean;
  releases: { tag: string; commit_id: string; notes: string; created_at: string }[];
};
export type TeamChange = {
  name: string;
  action: "create" | "delete" | "add" | "remove";
  user_id?: string;
};
type Message = {
  id: string;
  body: string | null;
  state?: string;
  reviewer_user_id?: string;
  author_user_id?: string;
};
export type Reply = {
  body: string;
  state?: undefined | "approved" | "changes_requested" | "dismissed";
};

export function workspaceApi(id: string) {
  const base = "/repositories/" + encodeURIComponent(id) + "/workspace";
  return {
    load: (offset: number) => apiClient.get<Workspace>(base + "?offset=" + offset),
    edit: (change: Change) => apiClient.post<{ commit_id: string | null }, Change>(base, change),
  };
}

export function teamApi(id: string) {
  const base = "/organizations/" + encodeURIComponent(id) + "/teams";
  return {
    load: (offset: number) => apiClient.get<Record<string, string[]>>(base + "?offset=" + offset),
    edit: (change: TeamChange) => apiClient.post<{ name: string }, TeamChange>(base, change),
  };
}

export function conversation(repo: string, id: string, review: boolean) {
  const path =
    "/repositories/" +
    encodeURIComponent(repo) +
    (review ? "/pull-requests/" : "/issues/") +
    encodeURIComponent(id) +
    (review ? "/reviews" : "/comments");
  return {
    load: (offset: number) => apiClient.get<Message[]>(path + "?offset=" + offset),
    send: (reply: Reply) => apiClient.post<Message, Reply>(path, reply),
  };
}
