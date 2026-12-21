# CommitVerse Hub design system

## Direction

Use violet, aqua and coral radial gradients to give frosted surfaces depth.
Keep the SVG branch mark and interactive commit history crisp. Use the
shared Button, Input, Card, Navbar and Modal in Controls.tsx. Reserve glass
for navigation, forms, cards and dialogs. Keep code and diffs on opaque
surfaces. Use a split account layout from 768px and prioritize the form on
smaller screens. Use only CSS and SVG for decorative visuals.

## Implementation

[Global tokens and fonts](apps/hub-web/src/index.css) load before the ordered
[style entry point](apps/hub-web/src/App.css). Keep shared controls in shared.css,
public sections in landing.css, session and account layouts in auth.css, code and
project tools in repository.css, and the signed-in shell and dashboard in
workspace.css. Reuse the line icons in components/Icon.tsx.

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | #f3f1ff | #0f0b1f |
| Raised surface | #ffffff | #292242 |
| Main text | #17132b | #f8f6ff |
| Secondary text | #534e69 | #c3bddc |
| Links | #5132bf | #c1afff |
| Positive state | #006c64 | #3de0d0 |
| Errors and destructive actions | #ac224a | #ff91ae |

- Set the initial theme before paint in index.html. Keep the theme color there
  in sync with ThemeProvider. Honor system, light and dark preferences.
- Use Inter for controls, daily work and dense headings. Use Fraunces for the
  public story, account headings and welcome. Use system monospace for refs,
  paths, code and identifiers. Keep touch form inputs at least 16px.
- Preserve the theme focus ring, explicit status text, diff signs and visible
  form labels. Respect reduced motion and reduced transparency. Hover feedback
  must have a keyboard and touch equivalent.
- Use a compact menu below 1024px. Trap focus while open, support Escape, return
  focus to the trigger on dismissal and close on navigation. Verify both the
  menu and the page with it closed.
- Quick switch opens with the workspace button or Command/Control + K. Filter
  already authorized results locally. Arrow keys move through matches. Enter
  opens a destination and Escape dismisses the dialog.
- Use native section links for long repository and organization pages.
  Account for the sticky headers when jumping to a section. Keep horizontal
  overflow inside code viewers and support wrapping file contents.

## Product truth

The public commit graph and Core walkthrough are interactive examples. The
landing page makes no API requests. Hub runs locally. Public browsing is
anonymous and read-only. Describe hosting, network Git transport, external CI
and hosted AI according to [PRODUCT.md](PRODUCT.md). Use only synthetic
fixtures for screenshots and follow [local verification](docs/DEVELOPMENT.md).
