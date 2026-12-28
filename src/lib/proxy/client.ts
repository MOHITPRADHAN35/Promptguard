import { buildUrl, type ProxyConfig } from "./config";
import { demoEvents, demoRequests, demoStats } from "./demo";
import type { GuardrailEvent, Health, Range, RequestLog, Stats } from "./types";

export class ProxyError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ProxyError";
  }
}

export async function proxyFetch<T>(
  config: ProxyConfig,
  path: string,
  params?: Record<string, string | number>,
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (config.adminKey) headers["Authorization"] = `Bearer ${config.adminKey}`;

  const mode = sessionStorage.getItem("pg-view");
  if (mode && path.startsWith("/api/") && config.baseUrl === location.origin) params = { ...params, mode };
  let res: Response;
  try {
    res = await fetch(buildUrl(config.baseUrl, path, params), {
      headers,
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new ProxyError(
      "No response. Check that the proxy is running and allows requests from this page (CORS).",
    );
  }
  if (res.status === 401 || res.status === 403) {
    throw new ProxyError("The proxy rejected the admin key.", res.status);
  }
  if (!res.ok) throw new ProxyError(`The proxy answered with status ${res.status}.`, res.status);
  try {
    return (await res.json()) as T;
  } catch {
    throw new ProxyError("The proxy did not answer with JSON.", res.status);
  }
}

const isDemo = (config: ProxyConfig) => !config.baseUrl;

export function getStats(config: ProxyConfig, range: Range): Promise<Stats> {
  if (isDemo(config)) return Promise.resolve(demoStats(Date.now(), range));
  return proxyFetch<Stats>(config, "/api/stats", { range });
}

export function getRequests(config: ProxyConfig, limit = 100): Promise<RequestLog[]> {
  if (isDemo(config)) return Promise.resolve(demoRequests(Date.now()));
  return proxyFetch<RequestLog[]>(config, "/api/requests", { limit });
}

export function getEvents(config: ProxyConfig, limit = 100): Promise<GuardrailEvent[]> {
  if (isDemo(config)) return Promise.resolve(demoEvents(Date.now()));
  return proxyFetch<GuardrailEvent[]>(config, "/api/guardrails/events", { limit });
}

export function getHealth(config: ProxyConfig): Promise<Health> {
  return proxyFetch<Health>(config, "/health");
}
