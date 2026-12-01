import type { Audit, Lineage, SourceInfo, Reference } from "./types";
export type HealthRun = {
  id: string;
  status: string;
  source_name: string;
  started_at: string;
  source: SourceInfo;
  counts: Record<string, number>;
  processed_record_count: number;
  validation_failure_count: number;
  acceptance_percentage: number | null;
  rejection_percentage: number | null;
  missing_downstream_record_count: number | null;
  duplicate_output_excess_count: number;
  schema_monitoring_enabled: boolean;
  lateness_monitoring_enabled: boolean;
  incidents: { id: string; incident_type: string; affected_count: number }[];
};
export type HealthReport = {
  scope: { source_kind: string | null };
  summary: Record<string, number | null | Record<string, number>>;
  items: HealthRun[];
  total: number;
  history: {
    status: string;
    points: HealthRun[];
    observations: number;
    truncated: boolean;
  };
};
export type ComparisonReport = {
  first: HealthRun;
  second: HealthRun;
  delta_first_minus_second: Record<string, number | null>;
  same_verified_source_subset: boolean;
  causal_claim: false;
};
export type Impact = {
  incident_id: string;
  run_id: string;
  status: string;
  total: number;
  records: {
    raw_order_id: number;
    source_identity: string;
    last_confirmed_stage: string;
    associated_absent_value: string | null;
    currency: string | null;
    expected_identity: unknown;
    observed_identity: unknown;
    physical_reporting_row_absent: boolean;
    evidence_refs: Reference[];
  }[];
  affected_reporting_output: string;
  monetary: {
    status: string;
    currency: string | null;
    associated_absent_value: string | null;
    verified_subtotal: string | null;
  };
  unknowns: string[];
};
export type Scores = {
  true_positives: number;
  false_positives: number;
  false_negatives: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  undefined_reasons: Record<string, string | null>;
  per_type: Record<string, Scores>;
};
export type LabCase = {
  scenario: string;
  status: string;
  failure_code?: string;
  detector_execution_ms: number;
  ground_truth: { incident_type: string; source_identity: string }[];
  predictions: { incident_type: string; source_identity: string }[];
  metrics: Scores;
  injection: { details: string; clock_semantics: string };
  incidents: {
    id: string;
    incident_type: string;
    affected_count: number;
    evidence: unknown;
    lineage: Lineage;
    replay: Audit["report"] | null;
    replay_availability: string;
    replay_rejection?: string;
  }[];
};
export type Evaluation = {
  id: string;
  source_run_id: string;
  source_fingerprint: string;
  status: string;
  reused?: boolean;
  started_at: string;
  selected_record_count: number;
  metrics: Scores;
  cases: LabCase[];
  limitations: string[];
  config: { scenario: string; seed: number; record_limit: number };
  source_applied: false;
};
export type EvaluationPage = {
  items: Pick<
    Evaluation,
    "id" | "source_run_id" | "status" | "config" | "metrics" | "started_at"
  >[];
  total: number;
};
const obj = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
function decode<T>(v: unknown, valid: boolean): T {
  if (!valid) throw new Error("Unsupported analytics response");
  return v as T;
}
export const decodeDataHealth = (v: unknown) =>
  decode<HealthReport>(
    v,
    obj(v) &&
      obj(v.summary) &&
      obj(v.scope) &&
      Array.isArray(v.items) &&
      obj(v.history),
  );
export const decodeComparison = (v: unknown) =>
  decode<ComparisonReport>(
    v,
    obj(v) &&
      obj(v.first) &&
      obj(v.second) &&
      obj(v.delta_first_minus_second) &&
      v.causal_claim === false,
  );
export const decodeImpact = (v: unknown) =>
  decode<Impact>(
    v,
    obj(v) &&
      typeof v.incident_id === "string" &&
      typeof v.run_id === "string" &&
      obj(v.monetary) &&
      Array.isArray(v.records) &&
      Array.isArray(v.unknowns),
  );
export const decodeEvaluation = (v: unknown) =>
  decode<Evaluation>(
    v,
    obj(v) &&
      typeof v.id === "string" &&
      typeof v.source_run_id === "string" &&
      v.source_applied === false &&
      obj(v.metrics) &&
      Array.isArray(v.cases),
  );
export const decodeEvaluations = (v: unknown) =>
  decode<EvaluationPage>(
    v,
    obj(v) && Array.isArray(v.items) && typeof v.total === "number",
  );
