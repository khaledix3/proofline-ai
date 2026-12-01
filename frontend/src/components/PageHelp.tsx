import { tr } from "../i18n";
import type { View } from "../router";

type Help = {
  what: string;
  like: string;
  steps: string[];
  terms?: [string, string][];
};

/** One short, plain explanation at the top of every page. */
const help: Partial<Record<View, Help>> = {
  Runs: {
    what: "Every file that ProofLine checked shows up here, with how many orders were OK and how many had a problem.",
    like: "Like a list of exam papers: each one shows its score.",
    steps: [
      "Find the file you care about",
      "Look at OK vs rejected",
      "Press “Inspect” to see its problems",
    ],
  },
  "Saved audits": {
    what: "Every safe fix that someone tried is saved here, with its result. None of these changed the real data.",
    like: "Like a notebook where you write down each experiment and what happened.",
    steps: [
      "Pick a problem",
      "Open “Fix it safely”",
      "See the fixes that were tried",
    ],
  },
  "Data Health": {
    what: "A health report for all the data: how many orders were checked, how many were OK, and how that changed over time.",
    like: "Like a medical check-up, but for your data.",
    steps: [
      "Read the big numbers at the top",
      "Look at the chart to see if things got better or worse",
      "Compare two files to see what changed",
    ],
  },
  "Reliability Lab": {
    what: "Here we test ProofLine itself. We take good data, break it on purpose, and check that ProofLine notices every mistake.",
    like: "Like a fire drill: you start a pretend fire to make sure the alarm really works.",
    steps: [
      "Choose which data to use",
      "Choose what to break (scenario)",
      "Press the button and read the score",
    ],
    terms: [
      [
        "Scenario",
        "Which mistake we make on purpose. For example: copy an order.",
      ],
      [
        "Seed",
        "No need to change it. It just makes the test give the same result if you run it again.",
      ],
      [
        "Valid source records",
        "How many orders from the file we test with. 25 is enough.",
      ],
      [
        "Precision / Recall / F1",
        "Like an exam grade: 1 means ProofLine caught every mistake and never got it wrong. Closer to 0 is worse.",
      ],
    ],
  },
};

export function PageHelp({ view }: { view: View }) {
  const page = help[view];
  if (!page) return null;
  return (
    <section className="page-help" aria-label={tr("What is this page?")}>
      <h2>{tr("What is this page?")}</h2>
      <p className="page-help-what">{tr(page.what)}</p>
      <p className="page-help-like">≈ {tr(page.like)}</p>
      <ol>
        {page.steps.map((step, index) => (
          <li key={step}>
            <b>{index + 1}</b>
            {tr(step)}
          </li>
        ))}
      </ol>
      {page.terms && (
        <details>
          <summary>{tr("What do the words mean?")}</summary>
          <dl>
            {page.terms.map(([term, meaning]) => (
              <div key={term}>
                <dt>{tr(term)}</dt>
                <dd>{tr(meaning)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </section>
  );
}
