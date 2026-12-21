import { expect, test } from "@playwright/test";

test("browser sessions survive reload and enforce CSRF and exact Origin", async ({
  browser,
  page,
  context,
}) => {
  const email = `browser-${Date.now()}@example.test`;
  await page.goto("/");

  const registration = await page.evaluate(async (accountEmail) => {
    const response = await fetch("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: accountEmail,
        password: "integration test password",
        username: `browser${Date.now()}`,
      }),
    });
    return {
      status: response.status,
      csrfToken: response.headers.get("X-CSRF-Token"),
      body: await response.json(),
    };
  }, email);

  expect(registration.status).toBe(200);
  expect(registration.csrfToken).toBeTruthy();

  const sessionCookie = (await context.cookies()).find(
    (cookie) => cookie.name === "commitverse_session",
  );
  expect(sessionCookie).toBeDefined();
  expect(sessionCookie?.httpOnly).toBe(true);
  expect(sessionCookie?.secure).toBe(true);
  expect(sessionCookie?.sameSite).toBe("Lax");
  expect(JSON.stringify(registration.body)).not.toContain(sessionCookie?.value);
  expect(await page.evaluate(() => document.cookie)).not.toContain("commitverse_session=");

  const csrfToken = registration.csrfToken;
  if (!csrfToken) {
    throw new Error("Registration did not return a CSRF token.");
  }

  const missingCsrf = await page.evaluate(async () => {
    const response = await fetch("/api/v1/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: "missing-csrf",
        name: "Missing CSRF",
      }),
    });
    return { status: response.status, body: await response.json() };
  });
  expect(missingCsrf.status).toBe(403);
  expect(missingCsrf.body.error.code).toBe("csrf_validation_failed");

  const createdOrganization = await page.evaluate(async (token) => {
    const response = await fetch("/api/v1/organizations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": token,
      },
      body: JSON.stringify({
        slug: "browser-org",
        name: "Browser Organization",
      }),
    });
    return { status: response.status, body: await response.json() };
  }, csrfToken);
  expect(createdOrganization.status).toBe(201);
  expect(createdOrganization.body.slug).toBe("browser-org");

  await page.reload();
  const restoredSession = await page.evaluate(async () => {
    const response = await fetch("/api/v1/me");
    return {
      status: response.status,
      csrfToken: response.headers.get("X-CSRF-Token"),
      body: await response.json(),
    };
  });
  expect(restoredSession.status).toBe(200);
  expect(restoredSession.body.email).toBe(email);
  expect(restoredSession.csrfToken).toBeTruthy();

  const disallowedOriginPage = await browser.newPage();
  try {
    await disallowedOriginPage.goto("http://127.0.0.1:4175/");
    const originRejection = await disallowedOriginPage.evaluate(async () => {
      const response = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: `disallowed-${Date.now()}@example.test`,
          password: "integration test password",
          username: `disallowed${Date.now()}`,
        }),
      });
      return { status: response.status, body: await response.json() };
    });
    expect(originRejection.status).toBe(403);
    expect(originRejection.body.error.code).toBe("origin_not_allowed");
  } finally {
    await disallowedOriginPage.close();
  }
});

test("the centralized API client uses the Vite proxy, cookie session, and CSRF header", async ({
  page,
}) => {
  await page.goto("/");

  const result = await page.evaluate(async (clientModulePath) => {
    const { apiClient } = await import(clientModulePath);
    const suffix = Date.now().toString();
    const email = `api-client-${suffix}@example.test`;
    const registered = await apiClient.post("/auth/register", {
      email,
      password: "integration test password",
      username: `apiclient${suffix}`,
    });
    const slug = `api-client-${suffix}`;
    const organization = await apiClient.post("/organizations", {
      slug,
      name: "API Client Integration",
    });
    const currentUser = await apiClient.get("/me");

    return {
      registeredEmail: registered?.email,
      organizationSlug: organization?.slug,
      currentUserEmail: currentUser?.email,
      hasCsrfToken: apiClient.hasCsrfToken,
      documentCookie: document.cookie,
    };
  }, "/src/api/client.ts");

  expect(result.registeredEmail).toMatch(/^api-client-.*@example\.test$/);
  expect(result.organizationSlug).toMatch(/^api-client-\d+$/);
  expect(result.currentUserEmail).toBe(result.registeredEmail);
  expect(result.hasCsrfToken).toBe(true);
  expect(result.documentCookie).not.toContain("commitverse_session=");
});

test("authentication screens register, log in, navigate, and revoke real API sessions", async ({
  page,
  context,
}) => {
  const suffix = Date.now().toString();
  const email = `auth-screen-${suffix}@example.test`;
  const username = `authscreen${suffix}`;
  const password = "authentication screen integration password";
  const logoutCsrfTokens: string[] = [];

  page.on("request", (request) => {
    if (request.url().endsWith("/api/v1/auth/logout")) {
      logoutCsrfTokens.push(request.headers()["x-csrf-token"] ?? "");
    }
  });

  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Display name (optional)").fill("Integration Developer");
  await page.getByRole("textbox", { name: "Password" }).fill(password);
  await page.getByRole("button", { name: "Create your account" }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Welcome, Integration Developer" })).toBeVisible();
  await expect(page.getByText("Integration Developer", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Application navigation" }).getByRole("link", {
      name: "Repositories",
    }),
  ).toBeVisible();

  const registrationCookie = (await context.cookies()).find(
    (cookie) => cookie.name === "commitverse_session",
  );
  expect(registrationCookie?.httpOnly).toBe(true);
  expect(registrationCookie?.secure).toBe(true);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await context.cookies()).some((cookie) => cookie.name === "commitverse_session")).toBe(
    false,
  );

  await page.goto("/app/repositories");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByText("Sign in is required to continue to your requested page."),
  ).toBeVisible();

  await page.getByLabel("Email address").fill(email);
  await page.getByRole("textbox", { name: "Password" }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/app\/repositories$/);
  await expect(page.getByRole("heading", { name: "Repositories", exact: true })).toBeVisible();
  await expect(page.getByText("Integration Developer")).toBeVisible();
  expect((await context.cookies()).some((cookie) => cookie.name === "commitverse_session")).toBe(
    true,
  );

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await context.cookies()).some((cookie) => cookie.name === "commitverse_session")).toBe(
    false,
  );
  expect(logoutCsrfTokens).toHaveLength(2);
  expect(logoutCsrfTokens.every((token) => token.length > 0)).toBe(true);

  await page.goto("/app");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("personal repository creation, editing, and deletion use the real API", async ({ page }) => {
  const suffix = Date.now().toString();
  await page.goto("/register");
  await page.getByLabel("Email address").fill(`repository-${suffix}@example.test`);
  await page.getByLabel("Username").fill(`repository${suffix}`);
  await page.getByRole("textbox", { name: "Password" }).fill("repository integration password");
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page
    .getByRole("navigation", { name: "Application navigation" })
    .getByRole("link", { name: "Repositories" })
    .click();
  await expect(page.getByRole("heading", { name: "Repositories", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "New repository" }).click();
  await expect(page).toHaveURL(/\/app\/repositories\/new$/);
  await expect(page.getByRole("heading", { name: "New repository" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Repository name").pressSequentially(`browser-project-${suffix}`);
  await expect(page.getByLabel("Repository name")).toHaveValue(`browser-project-${suffix}`);
  await page.getByLabel("Description (optional)").fill("A description to clear.");
  await page.getByRole("button", { name: "Create repository" }).click();

  await expect(page).toHaveURL(/\/app\/repositories\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: `browser-project-${suffix}` })).toBeVisible();
  await page.getByLabel("Repository name").fill(`renamed-${suffix}`);
  await page.getByLabel("Description (optional)").fill("");
  await page.getByRole("radio", { name: /Public/ }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status")).toContainText("Changes saved.");
  await expect(page.getByRole("heading", { name: `renamed-${suffix}` })).toBeVisible();
  await expect(page.locator(".repository-detail-header .repository-visibility-tag")).toHaveText(
    "public",
  );
  await expect(page.locator(".repository-detail-description")).toHaveText(
    "No description provided.",
  );

  await page.getByRole("button", { name: "Delete repository" }).click();
  await page.getByRole("button", { name: "Confirm deletion" }).click();
  await expect(page).toHaveURL(/\/app\/repositories$/);
  await expect(
    page.getByRole("heading", { name: "Your repositories will live here." }),
  ).toBeVisible();
});

test("profile settings update the authenticated account through the real API", async ({ page }) => {
  const suffix = Date.now().toString();
  await page.goto("/register");
  await page.getByLabel("Email address").fill(`profile-${suffix}@example.test`);
  await page.getByLabel("Username").fill(`profile${suffix}`);
  await page.getByLabel("Display name (optional)").fill("Profile Developer");
  await page.getByRole("textbox", { name: "Password" }).fill("profile integration password");
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.getByRole("link", { name: "Profile settings" }).click();
  await expect(page).toHaveURL(/\/app\/settings\/profile$/);
  await page.getByLabel("Username").fill(`updatedprofile${suffix}`);
  await page.getByLabel("Display name").fill("Updated Profile Developer");
  await page.getByLabel(/Bio/).fill("Building a more personal CommitVerse.");
  await page.getByRole("button", { name: "Save profile" }).click();

  await expect(page.getByRole("status")).toHaveText("Profile saved.");
  await expect(page.getByRole("link", { name: "Profile settings" })).toBeVisible();
});

test("repository owners manage direct access and invite a user to browse a private repository", async ({
  browser,
  page,
}) => {
  const suffix = Date.now().toString();
  const ownerEmail = `repository-owner-${suffix}@example.test`;
  const ownerUsername = `repoowner${suffix}`;
  const inviteeEmail = `repository-invitee-${suffix}@example.test`;
  const inviteeUsername = `repoinvitee${suffix}`;

  await page.goto("/register");
  await page.getByLabel("Email address").fill(ownerEmail);
  await page.getByLabel("Username").fill(ownerUsername);
  await page.getByLabel("Display name (optional)").fill("Repository Owner");
  await page
    .getByRole("textbox", { name: "Password" })
    .fill("repository owner integration password");
  await page.getByRole("button", { name: "Create your account" }).click();
  await expect(page).toHaveURL(/\/app$/);

  const inviteeContext = await browser.newContext();
  const inviteePage = await inviteeContext.newPage();
  try {
    await inviteePage.goto("/");
    const registration = await inviteePage.evaluate(
      async ({ email, username }) => {
        const response = await fetch("/api/v1/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            password: "repository invitee integration password",
            username,
            display_name: "Repository Invitee",
          }),
        });
        return { status: response.status, body: await response.json() };
      },
      { email: inviteeEmail, username: inviteeUsername },
    );
    expect(registration.status).toBe(200);

    await page.getByRole("link", { name: "Repositories" }).click();
    await page.getByRole("link", { name: "New repository" }).click();
    await expect(page).toHaveURL(/\/app\/repositories\/new$/);
    await expect(page.getByRole("heading", { name: "New repository" })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Repository name").pressSequentially(`shared-${suffix}`);
    await expect(page.getByLabel("Repository name")).toHaveValue(`shared-${suffix}`);
    await page.getByRole("button", { name: "Create repository" }).click();
    await expect(page.getByRole("heading", { name: `shared-${suffix}` })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Repository access" })).toBeVisible();

    const userSearch = page.getByRole("textbox", {
      name: "Search users to grant repository access",
    });
    await userSearch.fill("Repository Invitee");
    await page.getByRole("button", { name: `Repository Invitee (@${inviteeUsername})` }).click();
    await page.getByRole("button", { name: "Grant access" }).click();
    const roleSelector = page.getByRole("combobox", {
      name: `Access role for Repository Invitee (@${inviteeUsername})`,
    });
    await expect(roleSelector).toHaveValue("reader");
    await roleSelector.selectOption("writer");
    await expect(roleSelector).toHaveValue("writer");
    await page.getByRole("button", { name: "Revoke access" }).click();
    await page.getByRole("button", { name: "Confirm revoke" }).click();
    await expect(page.getByText("No direct collaborators have access yet.")).toBeVisible();

    await page.getByRole("textbox", { name: "Invitation email" }).fill(inviteeEmail);
    await page.getByRole("button", { name: "Create invitation" }).click();
    const invitationToken = await page
      .locator(".repository-access-section .organization-invitation-token code")
      .textContent();
    expect(invitationToken).toBeTruthy();

    await inviteePage.goto("/app/repositories/invitations/accept");
    await expect(
      inviteePage.getByRole("heading", { name: "Accept a repository invitation" }),
    ).toBeVisible();
    await inviteePage
      .getByRole("textbox", { name: "Repository invitation token" })
      .fill(invitationToken ?? "");
    await inviteePage.getByRole("button", { name: "Accept invitation" }).click();

    await expect(inviteePage).toHaveURL(/\/app\/repository-browser\/[0-9a-f-]+$/);
    await expect(inviteePage.getByText(/Repository ID:/)).toContainText("Repository ID:");
    await expect(inviteePage.getByText("Empty repository")).toBeVisible();
  } finally {
    await inviteeContext.close();
  }
});

test("teams, publishing, discussion, review and release use real storage", async ({ page }) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(9000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().endsWith("/me"))
      errors.push(r.status() + " " + new URL(r.url()).pathname);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error" && !msg.text().includes("401"))
      errors.push(msg.text().slice(0, 120));
  });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const capture = async (name: string) => {
    if (!process.env.CV_VISUAL) return;
    await page.evaluate(() => document.fonts.ready);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      for (const width of [360, 375, 390, 768, 1024, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
            ),
        );
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        if (overflow > 0) errors.push(name + " " + width + " overflow " + overflow);
        if ([375, 768, 1440].includes(width))
          await page.screenshot({
            path: process.env.CV_VISUAL + "/" + name + "-" + colorScheme + "-" + width + ".png",
            animations: "disabled",
            fullPage: name === "landing",
          });
      }
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  };
  const suffix = Date.now().toString();
  await page.goto("/");
  await capture("landing");
  if (process.env.CV_VISUAL) {
    await page.goto("/missing-page");
    await capture("missing");
    await page.goto("/login");
    await capture("login");
  }
  await page.goto("/register");
  await page.getByLabel("Email address").fill("publisher" + suffix + "@example.test");
  await page.getByLabel("Username").fill("pub" + suffix);
  await page.getByLabel(/Display name/).fill("Alex Rivera");
  await page.getByRole("textbox", { name: "Password" }).fill("publishing fixture password");
  await capture("register");
  await button("Create your account").click();
  await expect(page).toHaveURL(/\/app$/);
  await capture("dashboard");
  await page.keyboard.press("Control+k");
  const switcher = page.getByRole("dialog", { name: "Quick switch" });
  await expect(switcher.getByLabel("Filter destinations")).toBeFocused();
  await capture("switcher");
  await switcher.getByLabel("Filter destinations").fill("profile");
  await page.keyboard.press("ArrowDown");
  await expect(switcher.getByRole("link", { name: "Profile settings" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/settings\/profile$/);
  await expect(switcher).not.toBeVisible();
  await capture("profile");
  await page.goto("/app/organizations/new");
  await capture("new-organization");
  await page.getByLabel("Organization slug").fill("studio" + suffix);
  await page.getByLabel("Organization name").fill("Studio");
  await button("Create organization").click();
  await capture("organization");
  await page.locator("summary").filter({ hasText: "Teams" }).click();
  await page.getByLabel("Team name").fill("platform");
  await button("Create team").click();
  await page.getByLabel("Member from current page").selectOption({ label: "You" });
  await button("Add to platform").click();
  await expect(button("Remove from platform")).toBeVisible();
  await capture("team");
  if (process.env.CV_VISUAL) {
    await page.goto(page.url() + "/members");
    await capture("members");
    await page.getByRole("link", { name: "View organization repositories" }).click();
    await page.getByRole("link", { name: "New repository" }).click();
    await capture("org-create");
    await page.getByLabel("Repository name").fill("alpine");
    await page.getByRole("radio", { name: /Public/ }).check();
    await button("Create repository").click();
    await expect(page.getByRole("heading", { name: "alpine", exact: true })).toBeVisible();
    await capture("org-detail");
    const id = new URL(page.url()).pathname.split("/").at(-1);
    await page.getByRole("link", { name: "Organization repositories", exact: true }).click();
    await expect(page.getByRole("link", { name: "alpine" })).toBeVisible();
    await capture("org-list");
    await page.goto("/browse/" + id);
    await expect(page.getByText("Empty repository")).toBeVisible();
    await capture("public");
    await page.goto("/app/repository-browser/" + id);
    await expect(page.getByText("Empty repository")).toBeVisible();
    await capture("browser");
    await page.goto("/app/organizations");
    await capture("organizations");
    await page.goto("/app/invitations/accept");
    await capture("invite");
    await page.goto("/app/repositories/invitations/accept");
    await capture("invite-repo");
  }
  await page.goto("/app/repositories/new");
  await capture("create");
  await page.getByLabel("Repository name").fill("publishing-" + suffix);
  await button("Create repository").click();
  await page.locator("summary").filter({ hasText: "Branches, tags" }).click();
  const tools = page
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "Branches, tags" }) });
  await tools.getByLabel("README.md").fill("# First revision");
  await button("Commit to main").click();
  await button("New branch").click();
  await page.getByLabel("Branch name", { exact: true }).fill("docs");
  await button("Create branch").click();
  await tools.getByLabel("Source branch").selectOption({ label: "docs" });
  await button("Edit README").click();
  await expect(tools.getByLabel("README.md")).toHaveValue("# First revision");
  await tools.getByLabel("README.md").fill("# Second revision");
  await button("Commit to docs").click();
  await expect(tools.getByRole("status")).toContainText("Saved.");
  await page.getByLabel("Issue title").fill("Check documentation");
  await button("Create issue").click();
  await page.locator("summary", { hasText: "Comments" }).click();
  await page.getByLabel("Comment", { exact: true }).fill("Ready for review");
  await button("Post comment").click();
  await expect(page.getByText("Ready for review", { exact: true })).toBeVisible();
  await page.getByLabel("Pull request title").fill("Revise README");
  await page.getByRole("textbox", { name: "Source branch" }).fill("docs");
  await button("Create pull request").click();
  await page.locator("summary", { hasText: "Reviews" }).click();
  await page.getByLabel("Review notes").fill("Checked formatting");
  await button("Submit review").click();
  await expect(page.getByText("Checked formatting", { exact: true })).toBeVisible();
  await button("Merge pull request").click();
  await expect(button("Merge pull request")).toHaveCount(0);
  await tools.getByLabel("Source branch").selectOption({ label: "main" });
  await button("New tag").click();
  await page.getByLabel("Tag name").fill("v1");
  await button("Create tag").click();
  await expect(tools.getByRole("status")).toContainText("Saved.");
  await button("New release").click();
  await page.getByLabel("Release notes").fill("Documentation update");
  await button("Publish release").click();
  await expect(tools.locator("article")).toContainText("Documentation update");
  await page.reload();
  await capture("detail");
  await button("README.md").click();
  await expect(page.locator(".repository-file-viewer")).toContainText("Second revision");
  // Exercise copy without touching the system clipboard.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          document.documentElement.dataset.copied = text;
        },
      },
    });
  });
  await button("Copy file").click();
  await expect(page.locator("html")).toHaveAttribute("data-copied", /# Second revision/);
  await button("Wrap lines").click();
  await expect(page.locator(".repository-file-viewer pre")).toHaveCSS("white-space", "pre-wrap");
  await page.locator(".repository-history-commit").first().click();
  await expect(page.locator(".repository-diff-list")).toContainText("Second revision");
  await expect(page).toHaveURL(/file=README.md.*commit=/);
  await page.reload();
  await expect(page.locator(".repository-diff-list")).toContainText("Second revision");
  await page.locator(".repository-diff-list").scrollIntoViewIfNeeded();
  await capture("repository");
  await page.goBack();
  await expect(page.locator(".repository-file-viewer")).toContainText("Second revision");
  await expect(page.locator(".repository-diff-list")).toHaveCount(0);
  await page.locator("summary", { hasText: "Branches, tags" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await button("Archive repository").click();
  await button("Restore repository").click();
  await expect(button("Archive repository")).toBeVisible();
  if (process.env.CV_VISUAL) {
    await page.goto("/app/repositories");
    await expect(page.getByRole("link", { name: /View repository publishing/ })).toBeVisible();
    await capture("repositories");
    const more = button("Show more activity");
    await more.click();
    await expect(button("Show less")).toHaveAttribute("aria-expanded", "true");
    await page.goto("/app");
    await capture("populated");
  }
  expect(errors).toEqual([]);
});
