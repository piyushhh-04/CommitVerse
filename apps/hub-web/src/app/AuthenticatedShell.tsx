import { Navbar } from "../components/Controls";
import { Icon } from "../components/Icon";
import { QuickSwitch } from "../components/QuickSwitch";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ThemeToggle } from "../theme/ThemeProvider";
import { useMobileNavigation } from "./useMobileNavigation";

function requestsHeadingFocus(state: unknown): boolean {
  return (
    typeof state === "object" &&
    state !== null &&
    "focusDestinationHeading" in state &&
    state.focusDestinationHeading === true
  );
}

export function AuthenticatedShell() {
  const auth = useAuth();
  const location = useLocation();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const isNavigationOpen = openPath === location.key;
  if (openPath !== null && !isNavigationOpen) setOpenPath(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const navigationRef = useRef<HTMLElement>(null);
  const previousPathname = useRef(location.pathname);
  const focusDestinationHeading = useRef(false);
  const isLogoutPending = auth.operation.status === "pending" && auth.operation.action === "logout";
  const logoutError =
    auth.operation.status === "error" && auth.operation.action === "logout"
      ? auth.operation.error
      : null;

  useMobileNavigation(isNavigationOpen, menuButtonRef, navigationRef, () => setOpenPath(null));

  useLayoutEffect(() => {
    const pathnameChanged = previousPathname.current !== location.pathname;
    previousPathname.current = location.pathname;
    if (
      !pathnameChanged ||
      (!focusDestinationHeading.current && !requestsHeadingFocus(location.state))
    ) {
      return;
    }

    focusDestinationHeading.current = false;
    const heading = document.getElementById("foundation-title");
    if (heading?.getAttribute("aria-busy") !== "true") heading?.focus();
  }, [location.pathname, location.state]);

  const [switchPath, setSwitchPath] = useState<string | null>(null);
  function showSwitcher() {
    if (isNavigationOpen) menuButtonRef.current?.focus();
    setOpenPath(null);
    setSwitchPath(location.key);
  }
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k" &&
        !event.defaultPrevented
      ) {
        event.preventDefault();
        if (!document.querySelector("dialog[open]")) showSwitcher();
      }
    }
    document.addEventListener("keydown", keyboard);
    return () => document.removeEventListener("keydown", keyboard);
  });
  if (switchPath !== null && switchPath !== location.key) setSwitchPath(null);

  if (auth.status !== "authenticated") return null;

  async function handleLogout() {
    try {
      await auth.logout();
    } catch {
      // AuthProvider reconciles the session and exposes the sanitized error.
    }
  }

  const navClass = `app-navigation${isNavigationOpen ? " is-open" : ""}`;

  function closeNavigation(destination: string, event: MouseEvent<HTMLAnchorElement>) {
    const target = event.currentTarget.target;
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey ||
      (target !== "" && target.toLowerCase() !== "_self")
    ) {
      return;
    }

    const isCompactNavigation = window.matchMedia("(max-width: 1023px)").matches;
    if (location.pathname === destination) {
      if (isNavigationOpen && isCompactNavigation) {
        menuButtonRef.current?.focus();
      }
    } else if (isCompactNavigation) {
      focusDestinationHeading.current = true;
    }
    setOpenPath(null);
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#app-main">
        Skip to content
      </a>
      <Navbar className="app-header">
        <div className="app-header-inner">
          <Link className="brand app-brand" to="/app" aria-label="CommitVerse Hub dashboard">
            <span className="brand-mark" aria-hidden="true" />
            <span>CommitVerse</span>
            <span className="app-brand-suffix">HUB</span>
          </Link>

          <button
            ref={menuButtonRef}
            className="app-menu-toggle"
            type="button"
            aria-label={
              isNavigationOpen ? "Close application navigation" : "Open application navigation"
            }
            aria-expanded={isNavigationOpen}
            aria-controls="app-navigation"
            onClick={() => setOpenPath(isNavigationOpen ? null : location.key)}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {isNavigationOpen ? (
                <path d="m5 5 10 10M15 5 5 15" />
              ) : (
                <path d="M3 6h14M3 10h14M3 14h14" />
              )}
            </svg>
          </button>

          <nav
            ref={navigationRef}
            className={navClass}
            id="app-navigation"
            aria-label="Application navigation"
          >
            <div className="app-navigation-links">
              <span className="nav-title">Workspace</span>
              <NavLink to="/app" end onClick={(event) => closeNavigation("/app", event)}>
                <Icon name="grid" /> Dashboard
              </NavLink>
              <NavLink
                to="/app/repositories"
                onClick={(event) => closeNavigation("/app/repositories", event)}
              >
                <Icon name="repo" /> Repositories
              </NavLink>
              <NavLink
                to="/app/organizations"
                onClick={(event) => closeNavigation("/app/organizations", event)}
              >
                <Icon name="team" /> Organizations
              </NavLink>
            </div>
            <button
              type="button"
              aria-haspopup="dialog"
              className="switch-trigger"
              onClick={showSwitcher}
            >
              <Icon name="search" />
              Quick switch <kbd aria-hidden="true">⌘ K</kbd>
            </button>
            <div className="app-navigation-account">
              <div className="app-user-summary">
                <span className="app-avatar" aria-hidden="true">
                  {Array.from(auth.user.display_name || auth.user.username)[0]?.toUpperCase()}
                </span>
                <span className="app-user-name">{auth.user.display_name}</span>
                <span className="app-user-username">@{auth.user.username}</span>
                <span className="app-user-email">{auth.user.email}</span>
              </div>
              <Link className="app-account-link" to="/app/settings/profile">
                <Icon name="user" /> Profile settings
              </Link>
              <ThemeToggle />
              <button
                className="app-logout-button"
                type="button"
                disabled={isLogoutPending}
                aria-busy={isLogoutPending}
                onClick={() => void handleLogout()}
              >
                <Icon name="logout" />
                {isLogoutPending ? "Signing out..." : "Sign out"}
              </button>
            </div>
          </nav>
        </div>
      </Navbar>

      {switchPath === location.key && (
        <QuickSwitch key={auth.user.id} userId={auth.user.id} close={() => setSwitchPath(null)} />
      )}
      <div className="app-content" id="app-main" tabIndex={-1}>
        {logoutError ? (
          <div className="app-operation-error" role="alert">
            <span>{logoutError.message}</span>
            {logoutError.requestId ? <span>Reference: {logoutError.requestId}</span> : null}
          </div>
        ) : null}
        <Outlet key={auth.user.id} />
      </div>
    </div>
  );
}
