import { useState } from "react";
import { tr } from "../i18n";

const KEY = "proofline-intro-hidden";
const hiddenAtStart = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

/** Short, plain-language intro: what ProofLine is and where its data comes from. */
export function Intro() {
  const [hidden, setHidden] = useState(hiddenAtStart);
  const toggle = (value: boolean) => {
    setHidden(value);
    try {
      localStorage.setItem(KEY, value ? "1" : "0");
    } catch {
      /* Storage may be unavailable. */
    }
  };
  if (hidden)
    return (
      <button className="intro-show" onClick={() => toggle(false)}>
        {tr("What is ProofLine?")}
      </button>
    );
  return (
    <section className="intro" aria-label={tr("What is ProofLine?")}>
      <button
        className="intro-close"
        aria-label={tr("Hide intro")}
        onClick={() => toggle(true)}
      >
        ×
      </button>
      <h2>{tr("ProofLine checks business data for hidden mistakes")}</h2>
      <p className="intro-lead">
        {tr(
          "When a company moves its sales data from one system to another, some orders can get lost, counted twice, or arrive late, and nobody notices. ProofLine finds these mistakes, explains them in plain words, and lets you test a fix without touching the real data.",
        )}
      </p>
      <ol className="intro-steps">
        <li>
          <b>1</b>
          {tr("Pick a problem from the list")}
        </li>
        <li>
          <b>2</b>
          {tr("Read what happened in simple words")}
        </li>
        <li>
          <b>3</b>
          {tr("Try a safe fix (your real data is never touched)")}
        </li>
      </ol>
      <h3>{tr("Where does the data come from?")}</h3>
      <div className="intro-sources">
        <article>
          <span className="intro-tag real">{tr("Real data")}</span>
          <p>
            {tr(
              "1,000 real sales lines from a UK online gift shop (2010–2011), shared publicly by the UCI Machine Learning Repository.",
            )}
          </p>
          <p className="intro-stats">
            <strong>743</strong> {tr("passed the checks")} ·{" "}
            <strong>257</strong> {tr("were rejected")}
          </p>
          <p className="intro-note">
            {tr(
              "Why rejected? 236 had no customer ID, and 21 were cancelled or returned orders.",
            )}
          </p>
          <a
            href="https://archive.ics.uci.edu/dataset/352/online+retail"
            target="_blank"
            rel="noreferrer"
          >
            {tr("See the original dataset")}
          </a>
        </article>
        <article>
          <span className="intro-tag test">{tr("Planted mistakes")}</span>
          <p>
            {tr(
              "Copies of the same real data where we broke something on purpose: deleted a row, copied one twice, renamed a column, or delayed a record. This proves ProofLine really catches each mistake.",
            )}
          </p>
        </article>
        <article>
          <span className="intro-tag demo">{tr("Practice examples")}</span>
          <p>
            {tr(
              "Small made-up examples, one for each kind of mistake, so you can explore safely.",
            )}
          </p>
        </article>
      </div>
    </section>
  );
}
