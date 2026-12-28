import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Copy, Loader2, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { PageHeader, Panel } from "@/components/dash/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useProxyConfig } from "@/hooks/use-proxy";
import { proxyFetch } from "@/lib/proxy/client";
import {
  DEFAULT_PROXY_URL,
  EMPTY_CONFIG,
  normalizeBaseUrl,
  saveConfig,
  type ProxyConfig,
} from "@/lib/proxy/config";
import { ENDPOINTS } from "@/lib/proxy/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/connect")({
  head: () => ({
    meta: [
      { title: "Connect — Promptguard" },
      {
        name: "description",
        content: "Point the dashboard at your self-hosted proxy and route your app through it with one line.",
      },
      { property: "og:title", content: "Connect — Promptguard" },
      {
        property: "og:description",
        content: "Point the dashboard at your self-hosted proxy and route your app through it with one line.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Connect,
});

type Check = { ok: boolean; message: string };
type Checks = Partial<Record<(typeof ENDPOINTS)[number]["key"], Check>>;

async function runChecks(config: ProxyConfig): Promise<Checks> {
  const results = await Promise.all(
    ENDPOINTS.map(async (e): Promise<[string, Check]> => {
      try {
        await proxyFetch<unknown>(config, e.path);
        return [e.key, { ok: true, message: "Responding" }];
      } catch (err) {
        return [e.key, { ok: false, message: err instanceof Error ? err.message : "Failed" }];
      }
    }),
  );
  return Object.fromEntries(results) as Checks;
}

const SNIPPETS = {
  Python: (url: string) => `from openai import OpenAI

client = OpenAI(
    api_key="my-app-virtual-key",
    base_url="${url}/v1",
)`,
  Node: (url: string) => `import OpenAI from "openai";

const client = new OpenAI({
  apiKey: "my-app-virtual-key",
  baseURL: "${url}/v1",
});`,
  curl: (url: string) => `curl ${url}/v1/chat/completions \\
  -H "Authorization: Bearer my-app-virtual-key" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"gpt-4o-mini","messages":[{"role":"user","content":"Hello"}]}'`,
} as const;
type Lang = keyof typeof SNIPPETS;
const LANGS = Object.keys(SNIPPETS) as Lang[];

function Connect() {
  const { config, connected } = useProxyConfig();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [key, setKey] = useState("");
  const [checks, setChecks] = useState<Checks>({});
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState<Lang>("Python");

  // Fill the form with the saved connection once it is read from this browser.
  useEffect(() => {
    setUrl(config.baseUrl);
    setKey(config.adminKey);
  }, [config.baseUrl, config.adminKey]);

  const shownUrl = normalizeBaseUrl(url) || DEFAULT_PROXY_URL;
  const snippet = SNIPPETS[lang](shownUrl);

  async function connect(e: FormEvent) {
    e.preventDefault();
    const next: ProxyConfig = { baseUrl: normalizeBaseUrl(url), adminKey: key.trim() };
    if (!next.baseUrl) {
      toast.error("Enter the address of your proxy first.");
      return;
    }
    setBusy(true);
    const result = await runChecks(next);
    setBusy(false);
    setChecks(result);
    const failed = Object.values(result).filter((c) => !c.ok).length;
    if (failed > 0) {
      toast.error("Check the address and admin key. Connection not saved.");
      return;
    }
    saveConfig(next);
    await queryClient.invalidateQueries({ queryKey: ["proxy"] });
    if (failed === 0) toast.success("Connected. The dashboard now shows live data.");
    else toast.error(`Connected, but ${failed} of ${ENDPOINTS.length} endpoints did not respond.`);
  }

  function disconnect() {
    queryClient.clear();
    saveConfig(EMPTY_CONFIG);
    setChecks({});
    toast("Disconnected. Showing sample data again.");
  }

  return (
    <>
      <PageHeader
        title="Connect"
        description="Link this dashboard to your proxy, then route your app through it with one line."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Proxy connection</h2>
            <span
              className={cn(
                "rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium",
                connected ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
              )}
            >
              {connected ? "CONNECTED" : "SAMPLE DATA"}
            </span>
          </div>
          <form onSubmit={connect} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="proxy-url">Proxy address</Label>
              <Input
                id="proxy-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={DEFAULT_PROXY_URL}
                className="font-mono text-sm"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="admin-key">Admin key (optional)</Label>
              <Input
                id="admin-key"
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="Sent as a Bearer token"
                className="font-mono text-sm"
                autoComplete="off"
              />
              <p className="text-xs text-muted-foreground">
                Saved for this tab only. Use a dashboard key, never a provider key.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : null}
                Save and test
              </Button>
              {connected ? (
                <Button type="button" variant="outline" onClick={disconnect}>
                  Disconnect
                </Button>
              ) : null}
            </div>
          </form>
        </Panel>

        <Panel className="overflow-hidden">
          <div className="px-5 pt-5">
            <h2 className="text-sm font-semibold">What the dashboard reads</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Four GET endpoints returning JSON. Your proxy must allow requests from this page
              (CORS).
            </p>
          </div>
          <ul className="mt-3 divide-y">
            {ENDPOINTS.map((e) => {
              const check = checks[e.key];
              return (
                <li key={e.key} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-medium">GET {e.path}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {check && !check.ok ? check.message : e.label}
                    </p>
                  </div>
                  {check ? (
                    <span
                      className={cn(
                        "grid size-6 shrink-0 place-items-center rounded-full",
                        check.ok ? "bg-success-soft text-success" : "bg-danger-soft text-danger",
                      )}
                      aria-label={check.ok ? "Responding" : "Not responding"}
                    >
                      {check.ok ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                    </span>
                  ) : (
                    <span className="shrink-0 text-xs text-muted-foreground">Not tested</span>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <Panel className="mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <div>
            <h2 className="text-sm font-semibold">Route your app through the proxy</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              For live traffic, set UPSTREAM_KEY and a private VIRTUAL_KEY in the server .env file and rerun docker compose up -d. Replace the example key below with your virtual key.
            </p>
          </div>
          <div className="flex rounded-lg border bg-background p-0.5">
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={cn(
                  "rounded-md px-3 py-1 font-mono text-xs transition-colors",
                  l === lang
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="relative m-5 rounded-lg bg-foreground">
          <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-background">
            <code>{snippet}</code>
          </pre>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="absolute right-3 top-3 h-7 gap-1.5 text-xs"
            onClick={() => {
              void navigator.clipboard.writeText(snippet).then(() => toast.success("Copied"));
            }}
          >
            <Copy className="size-3.5" />
            Copy
          </Button>
        </div>
      </Panel>
    </>
  );
}
