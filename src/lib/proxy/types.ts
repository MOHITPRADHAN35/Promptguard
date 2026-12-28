// The data contract between this dashboard and the proxy backend.
// Every endpoint below is read with GET and returns JSON in these shapes.

export type Range = "today" | "24h" | "7d" | "30d";
export const RANGES: readonly Range[] = ["today", "24h", "7d", "30d"];

export type CacheStatus = "HIT" | "MISS" | "ERROR" | "BLOCKED";
export type RedactionType = "EMAIL" | "API_KEY" | "PHONE" | "CREDIT_CARD";

export interface StatsPoint {
  t: string; // ISO timestamp of the bucket start
  spendUsd: number;
  savedUsd: number;
  requests: number;
  cacheHits: number;
}

export interface ModelUsage {
  model: string;
  requests: number;
  spendUsd: number;
}

/** GET /api/stats?range=24h|7d|30d */
export interface Stats {
  spendUsd: number;
  savedUsd: number;
  requests: number;
  cacheEligible?: number;
  cacheHits: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  cachedLatencyMs: number;
  redactions: number;
  blocked: number;
  timeseries: StatsPoint[];
  models: ModelUsage[];
}

/** GET /api/requests?limit=100 — newest first */
export interface RequestLog {
  id: string;
  timestamp: string;
  model: string;
  cacheStatus: CacheStatus;
  statusCode: number;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  savedUsd: number;
  redactions: RedactionType[];
  /** The prompt after redaction. Raw secrets are never stored. */
  promptPreview: string;
}

/** GET /api/guardrails/events?limit=100 — newest first */
export interface GuardrailEvent {
  id: string;
  requestId: string;
  timestamp: string;
  action: "REDACTED" | "BLOCKED";
  type: RedactionType | "PROMPT_INJECTION";
  model: string;
}

/** GET /health */
export interface Health {
  status: string;
  version?: string;
  mode?: string;
  models?: string[];
}

export const ENDPOINTS = [
  { key: "health", path: "/health", label: "Health check" },
  { key: "stats", path: "/api/stats", label: "Spend, savings and latency totals" },
  { key: "requests", path: "/api/requests", label: "Request log" },
  { key: "events", path: "/api/guardrails/events", label: "Redactions and blocks" },
] as const;
