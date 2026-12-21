import { Card, Button } from "./Controls";
import { useState } from "react";
import { Icon } from "./Icon";

const points = [
  {
    icon: "branch",
    label: "main",
    command: "cv rev-parse main",
    detail: "The main branch tracks your latest stable commit.",
  },
  {
    icon: "code",
    label: "feature",
    command: "cv branch feature",
    detail: "A feature branch keeps changes separate until you merge.",
  },
  {
    icon: "tag",
    label: "v1.0",
    command: "cv tag v1.0",
    detail: "A tag gives a release commit a name.",
  },
] as const;

export function TechnicalHeroVisual() {
  const [active, setActive] = useState<number | null>(null);
  return (
    <Card className="hero-visual">
      <div className="history-bar">
        <Icon name="repo" />
        alpine <span> / </span> Commit history <small>Example</small>
      </div>
      <div
        className="graph"
        role="group"
        aria-label="Explore a sample commit history"
        onKeyDown={(e) => {
          if (e.key === "Escape") setActive(null);
        }}
      >
        <svg
          role="img"
          aria-label="Illustrative CommitVerse object and commit graph showing a feature branch merging into main before release"
          viewBox="0 0 1000 160"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="rail" gradientUnits="userSpaceOnUse" x2="1000">
              <stop stopColor="var(--violet)" stopOpacity="0" />
              <stop offset="0.13" stopColor="var(--violet)" />
              <stop offset="0.87" stopColor="var(--violet)" />
              <stop offset="1" stopColor="var(--violet)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0 120H1000" stroke="url(#rail)" />
          <path
            d="M270 120C355 120 335 40 425 40H575C665 40 645 120 730 120"
            stroke="var(--teal)"
          />
        </svg>
        {[14, 27, 40, 60, 73, 86].map((x) => (
          <i key={x} style={{ left: x + "%" }} />
        ))}
        {points.map(({ label, icon, detail }, index) => (
          <Button
            type="button"
            className={"ref-chip ref-" + index}
            key={label}
            aria-expanded={active === index}
            onClick={() => setActive(active === index ? null : index)}
          >
            <Icon name={icon} size={16} />
            {label}
            {active === index && <span className="ref-description">{detail}</span>}
          </Button>
        ))}
      </div>
      <div className="history-caption" aria-live="polite">
        {active === null ? (
          <>
            <Icon name="branch" size={16} />
            Choose a ref to see the Core command.
          </>
        ) : (
          <>
            <Icon name="terminal" size={16} />
            <code>{points[active]?.command}</code>
          </>
        )}
      </div>
    </Card>
  );
}
