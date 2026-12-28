export interface ProxyConfig {
  baseUrl: string;
  adminKey: string;
}

export const EMPTY_CONFIG: ProxyConfig = { baseUrl: "", adminKey: "" };
export const DEFAULT_PROXY_URL = "http://localhost:8080";
const STORAGE_KEY = "promptguard.connection";
const listeners = new Set<() => void>();

/** Trim, drop trailing slashes and a trailing /v1 so paths can be appended. */
export function normalizeBaseUrl(input: string): string {
  let url = input.trim();
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  url = url.replace(/\/+$/, "");
  url = url.replace(/\/v1$/i, "");
  return url;
}

export function buildUrl(
  baseUrl: string,
  path: string,
  params?: Record<string, string | number>,
): string {
  const base = normalizeBaseUrl(baseUrl);
  const clean = path.startsWith("/") ? path : `/${path}`;
  const query = params
    ? new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString()
    : "";
  return `${base}${clean}${query ? `?${query}` : ""}`;
}

export function parseConfig(raw: string): ProxyConfig {
  if (!raw) return EMPTY_CONFIG;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return EMPTY_CONFIG;
    const record = value as Record<string, unknown>;
    const baseUrl = record["baseUrl"];
    const adminKey = record["adminKey"];
    return {
      baseUrl: typeof baseUrl === "string" ? normalizeBaseUrl(baseUrl) : "",
      adminKey: typeof adminKey === "string" ? adminKey : "",
    };
  } catch {
    return EMPTY_CONFIG;
  }
}

export function readRawConfig(): string {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveConfig(config: ProxyConfig): void {
  const next: ProxyConfig = {
    baseUrl: normalizeBaseUrl(config.baseUrl),
    adminKey: config.adminKey.trim(),
  };
  try {
    if (next.baseUrl) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else window.sessionStorage.setItem(STORAGE_KEY, "{}");
  } catch {
    // storage unavailable: the connection lasts for this visit only
  }
  listeners.forEach((fn) => fn());
}

export function subscribeConfig(fn: () => void): () => void {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}
