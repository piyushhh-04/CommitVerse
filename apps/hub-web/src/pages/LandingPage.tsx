import { Card } from "../components/Controls";
import { useState } from "react";
import { Link } from "react-router-dom";
import { SiteHeader } from "../components/SiteHeader";
import { TechnicalHeroVisual } from "../components/TechnicalHeroVisual";
import { Icon } from "../components/Icon";

const steps = [
  {
    name: "Blob",
    description: "Stage a file to store its contents as a blob.",
    command: "cv add README.md",
    result: "README.md → blob",
  },
  {
    name: "Tree",
    description: "Group files and folders into a snapshot of your project.",
    command: "cv write-tree",
    result: "tree → README.md → blob",
  },
  {
    name: "Commit",
    description: "Save the snapshot with a message and a link to its history.",
    command: 'cv commit -m "Add project guide"',
    result: "commit → tree + parents",
  },
  {
    name: "Ref",
    description: "Give the current commit a name so you can return to it later.",
    command: "cv tag v1.0",
    result: "v1.0 → commit",
  },
] as const;
function ObjectExplorer() {
  const [step, setStep] = useState(0);
  const current = steps[step] ?? steps[0];
  return (
    <section
      className="object-explorer section-shell"
      id="how-it-works"
      aria-labelledby="object-model-title"
    >
      <div>
        <h2 id="object-model-title">What’s inside a commit?</h2>
        <div className="step-list">
          {steps.map(({ name, description }, index) => (
            <button
              type="button"
              key={name}
              aria-pressed={step === index}
              onClick={() => setStep(index)}
            >
              <span>0{index + 1}</span>
              <strong>{name}</strong>
              {index === step && <small>{description}</small>}
            </button>
          ))}
        </div>
      </div>
      <div className="example-scene">
        <div className="example-window">
          <div>
            <Icon name="terminal" />
            Core · Example
          </div>
          <pre aria-live="polite">
            <code>
              <span>$</span> cv init{"\n"}
              <span>$</span> echo "# Alpine" &gt; README.md
              {steps.slice(0, step + 1).map(({ command }) => (
                <span key={command}>
                  {"\n"}
                  <span>$</span> {command}
                </span>
              ))}
            </code>
          </pre>
          <samp>{current.result}</samp>
        </div>
      </div>
    </section>
  );
}
const questions = [
  [
    "Can I use Core with Git?",
    "Core uses Git-compatible loose objects and trees. It supports local workflows, with network transport, packfiles and full conflict resolution still out of scope.",
  ],
  [
    "Where does Hub run?",
    "Hub runs locally. Its repository storage currently supports a single worker.",
  ],
  [
    "How do invitations work?",
    "Create an invitation in Hub and share it privately with your teammate. Invitations are delivered manually.",
  ],
  ["Does Hub include a hosted AI assistant?", "AI remains future product scope."],
];
function LandingPage() {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <SiteHeader />
      <main className="landing" id="main-content">
        <section className="hero" id="top" aria-labelledby="hero-title">
          <div className="hero-copy-block">
            <h1 id="hero-title">
              Version control,
              <br />
              <span>
                built from the <em>objects up.</em>
              </span>
            </h1>
            <p className="hero-description">
              Track changes locally with Python Core. Hub adds account management, code review and
              releases.
            </p>
            <div className="hero-actions">
              <Link className="button button-primary" to="/register">
                Create account <Icon name="arrow" />
              </Link>
              <a className="button button-glass" href="#how-it-works">
                How it works <Icon name="down" size={16} />
              </a>
            </div>
          </div>
          <TechnicalHeroVisual />
        </section>
        <section
          className="capabilities-section section-shell"
          id="product"
          aria-labelledby="capabilities-title"
        >
          <h2 id="capabilities-title">From first commit to release.</h2>
          <div className="capability-ledger" role="list" aria-label="CommitVerse capabilities">
            <Card className="capability-row" role="listitem">
              <Icon name="terminal" size={42} />
              <h3>Core</h3>
              <p>
                Stage files, compare branches and merge compatible changes from the command line.
              </p>
              <span>Python · Local CLI</span>
            </Card>
            <Card className="capability-row" role="listitem">
              <Icon name="team" size={42} />
              <h3>Hub</h3>
              <p>
                Invite teammates, manage access and keep issues and pull requests alongside your
                code.
              </p>
              <span>FastAPI · Local workspace</span>
            </Card>
            <Card className="capability-row" role="listitem">
              <Icon name="code" size={42} />
              <h3>Repository browser</h3>
              <p>
                Browse authorized trees, files and diffs. Edit a README, review a branch and publish
                a release.
              </p>
              <span>Core + Hub</span>
            </Card>
          </div>
        </section>
        <ObjectExplorer />
        <section className="scope-section section-shell" id="faq" aria-labelledby="scope-title">
          <h2 id="scope-title">Common questions</h2>
          <div>
            {questions.map(([question, answer], index) => (
              <details key={question} open={index === questions.length - 1}>
                <summary>
                  {question}
                  <Icon name="plus" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="closing-section" aria-labelledby="next-title">
          <h2 id="next-title">Start your first repository.</h2>
          <Link className="button button-primary" to="/register">
            Create account
            <Icon name="arrow" />
          </Link>
        </section>
      </main>
      <footer className="site-footer section-shell">
        <a className="brand" href="#top">
          <span className="brand-mark" aria-hidden="true" />
          CommitVerse
        </a>
        <a href="https://github.com/piyushhh-04/CommitVerse" target="_blank" rel="noreferrer">
          Project repository <Icon name="external" />
        </a>
      </footer>
    </>
  );
}
export default LandingPage;
