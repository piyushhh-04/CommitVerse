import { Icon, type IconName } from "./Icon";

type SectionLink = { id: string; label: string; icon: IconName };
export function OrganizationNav({ manage }: { manage: boolean }) {
  const links: SectionLink[] = [
    { id: "organization-settings-title", label: "Details", icon: "grid" },
    { id: "organization-teams", label: "Teams", icon: "team" },
    { id: "organization-members-title", label: "Members", icon: "user" },
  ];
  if (manage)
    links.push({ id: "organization-invitations-title", label: "Invitations", icon: "mail" });
  return <SectionNav name="Organization" links={links} />;
}

export function RepositoryNav({ settingsId }: { settingsId?: string }) {
  const links: SectionLink[] = [
    { id: "repository-browse-title", label: "Files", icon: "code" },
    { id: "repository-history-title", label: "History", icon: "branch" },
    { id: "repository-collaboration-title", label: "Discussions", icon: "team" },
  ];
  if (settingsId) {
    links.push(
      { id: "access-title", label: "Access", icon: "lock" },
      { id: settingsId, label: "Settings", icon: "repo" },
    );
  }
  return <SectionNav name="Repository" links={links} />;
}

function SectionNav({ name, links }: { name: string; links: SectionLink[] }) {
  return (
    <nav className="repo-jumps" aria-label={name + " sections"}>
      {links.map(({ id, label, icon }) => (
        <a href={"#" + id} key={id}>
          <Icon name={icon} size={16} />
          {label}
        </a>
      ))}
    </nav>
  );
}
