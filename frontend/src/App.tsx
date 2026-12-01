import { useEffect, useState } from "react";
import { decodeHealth, decodeRuns } from "./api";
import { HealthCenter } from "./components/HealthCenter";
import { ReliabilityLab } from "./components/ReliabilityLab";
import { SourceFilter } from "./components/SourceFilter";
import { PageHelp } from "./components/PageHelp";
import { Anomalies } from "./components/Anomalies";
import { AssistantChat } from "./components/AssistantChat";
import { useResource } from "./hooks";
import { getLanguage, setLanguage, tr, type Language } from "./i18n";
import { Layout } from "./layout/Layout";
import { IncidentsPage } from "./pages/IncidentsPage";
import { RunsPage } from "./pages/RunsPage";
import { useRoute } from "./router";
import { Notice } from "./ui";
import "./App.css";

export default function App() {
  const [language, updateLanguage] = useState<Language>(getLanguage());
  const [view, navigate] = useRoute();
  const [runId, setRunId] = useState("");
  const [sourceKind, setSourceKind] = useState("");
  const [revision, setRevision] = useState(0);
  const [offset, setOffset] = useState(0);
  const health = useResource("/health", decodeHealth, revision);
  const runs = useResource(
    `/pipeline-runs?limit=20&offset=${offset}${sourceKind ? `&source_kind=${sourceKind}` : ""}`,
    decodeRuns,
    revision,
  );
  // Refresh data automatically: every 30 seconds while the tab is visible,
  // and immediately when the user comes back to the tab.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible")
        setRevision((current) => current + 1);
    };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const inspect = (id: string) => {
    setRunId(id);
    setSourceKind("");
    navigate("Incidents");
  };
  const changeSource = (value: string) => {
    setSourceKind(value);
    setOffset(0);
  };
  return (
    <Layout
      view={view}
      navigate={navigate}
      language={language}
      onLanguage={(value) => {
        setLanguage(value);
        updateLanguage(value);
        setRevision((current) => current + 1);
      }}
      connection={health.data ? "ok" : health.error ? "error" : "pending"}
    >
      {health.error && (
        <Notice error>
          {tr(
            "Backend connection failed. Start FastAPI on 127.0.0.1:8002 and refresh.",
          )}
        </Notice>
      )}
      <PageHelp view={view} />
      {view === "Runs" ? (
        <RunsPage
          runs={runs}
          sourceKind={sourceKind}
          setSourceKind={changeSource}
          offset={offset}
          setOffset={setOffset}
          inspect={inspect}
        />
      ) : view === "Data Health" ? (
        <>
          <div className="filters toolbar">
            <SourceFilter value={sourceKind} onChange={changeSource} />
          </div>
          <Anomalies sourceKind={sourceKind} revision={revision} />
          <HealthCenter
            key={sourceKind}
            sourceKind={sourceKind}
            revision={revision}
            inspect={inspect}
          />
        </>
      ) : view === "Reliability Lab" ? (
        <ReliabilityLab revision={revision} inspect={inspect} />
      ) : (
        <IncidentsPage
          runs={runs.data?.items}
          runId={runId}
          setRunId={setRunId}
          sourceKind={sourceKind}
          setSourceKind={changeSource}
          revision={revision}
          savedAudits={view === "Saved audits"}
          onUploaded={(id) => {
            setSourceKind("");
            setOffset(0);
            setRunId(id);
            setRevision((current) => current + 1);
          }}
        />
      )}
      <AssistantChat view={view} />
    </Layout>
  );
}
