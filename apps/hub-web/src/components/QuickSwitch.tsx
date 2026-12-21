import { Modal, Input } from "./Controls";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Icon, type IconName } from "./Icon";
import { listOrganizations } from "../api/organizations";
import { protectedQueryKey } from "../app/protectedQueryCache";
import { personalRepositoryListQueryOptions } from "../repositories/queries";

interface Destination {
  label: string;
  path: string;
  icon: IconName;
  group?: string;
}
const destinations: Destination[] = [
  { label: "Dashboard", path: "/app", icon: "grid" },
  { label: "Repositories", path: "/app/repositories", icon: "repo" },
  { label: "Organizations", path: "/app/organizations", icon: "team" },
  { label: "New repository", path: "/app/repositories/new", icon: "plus" },
  { label: "New organization", path: "/app/organizations/new", icon: "plus" },
  {
    label: "Accept repository invitation",
    path: "/app/repositories/invitations/accept",
    icon: "mail",
  },
  { label: "Accept organization invitation", path: "/app/invitations/accept", icon: "mail" },
  { label: "Profile settings", path: "/app/settings/profile", icon: "user" },
];

export function QuickSwitch({ userId, close }: { userId: string; close: () => void }) {
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const repositories = useQuery(
    personalRepositoryListQueryOptions(userId, { limit: 50, offset: 0 }),
  );
  const organizations = useQuery({
    queryKey: protectedQueryKey(userId, "organizations", "list"),
    queryFn: ({ signal }) => listOrganizations({ signal }),
  });
  const limited =
    (repositories.data?.total ?? 0) > (repositories.data?.items.length ?? 0) ||
    (organizations.data?.total ?? 0) > (organizations.data?.items.length ?? 0);
  const items: Destination[] = [
    ...destinations,
    ...(repositories.data?.items ?? []).map((item) => ({
      label: item.name,
      path: "/app/repositories/" + item.id,
      icon: "repo" as const,
      group: "Repository",
    })),
    ...(organizations.data?.items ?? []).map((item) => ({
      label: item.name,
      path: "/app/organizations/" + item.id,
      icon: "team" as const,
      group: "Organization",
    })),
  ];
  const results = items.filter((item) =>
    item.label.toLowerCase().includes(query.trim().toLowerCase()),
  );
  useEffect(() => {
    dialog.current?.showModal();
    input.current?.focus();
  }, []);
  function move(event: KeyboardEvent<HTMLDialogElement>) {
    const links = Array.from(event.currentTarget.querySelectorAll("a"));
    if (event.key === "Enter" && event.target === input.current) {
      event.preventDefault();
      links[0]?.click();
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const current = links.findIndex((link) => link === document.activeElement);
      const next =
        event.key === "ArrowDown" ? current + 1 : current === -1 ? links.length - 1 : current - 1;
      (links[next] ?? input.current)?.focus();
    }
  }
  return (
    <Modal
      className="command-dialog"
      ref={dialog}
      aria-label="Quick switch"
      onKeyDown={move}
      onClose={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <div>
        <div className="command-input">
          <Icon name="search" size={22} />
          <Input
            ref={input}
            aria-label="Filter destinations"
            placeholder="Find a destination…"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            aria-label="Close quick switch"
            onClick={() => dialog.current?.close()}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="command-results">
          {results.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              state={{ focusDestinationHeading: true }}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) dialog.current?.close();
              }}
            >
              <Icon name={item.icon} />
              {item.label}
              {item.group && <small>{item.group}</small>}
            </Link>
          ))}
          {(!results.length || repositories.isError || organizations.isError) && (
            <p role="status">
              {repositories.isError || organizations.isError
                ? "Some workspace results could not load."
                : repositories.isPending || organizations.isPending
                  ? "Loading workspace…"
                  : "No matching destinations."}
            </p>
          )}
        </div>
        {limited && (
          <p className="switch-limit">
            Showing up to 50 repositories and 50 organizations. Open their pages for the full lists.
          </p>
        )}
        <footer>↑ ↓ Navigate · Enter to open · Esc to close</footer>
      </div>
    </Modal>
  );
}
