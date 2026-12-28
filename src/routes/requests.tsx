import { createFileRoute, Link } from "@tanstack/react-router";

import { CacheBadge, EmptyRow, PageHeader, Panel, SourceNotice } from "@/components/dash/bits";
import { useRequests } from "@/hooks/use-proxy";
import { clock, ms, usd } from "@/lib/format";
import type { CacheStatus } from "@/lib/proxy/types";
import { cn } from "@/lib/utils";

const FILTERS = ["ALL", "HIT", "MISS", "ERROR", "BLOCKED"] as const;
type Filter = (typeof FILTERS)[number];

export const Route = createFileRoute("/requests")({
  validateSearch: (search: Record<string, unknown>): { status?: CacheStatus } => {
    const status = (["HIT", "MISS", "ERROR", "BLOCKED"] as const).find((s) => s === search["status"]);
    return status ? { status } : {};
  },
  head: () => ({
    meta: [
      { title: "Requests — Promptguard" },
      {
        name: "description",
        content: "Every request through the proxy: model, cache result, latency, tokens and cost.",
      },
      { property: "og:title", content: "Requests — Promptguard" },
      {
        property: "og:description",
        content: "Every request through the proxy: model, cache result, latency, tokens and cost.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Requests,
});

function Requests() {
  const filter: Filter = Route.useSearch().status ?? "ALL";
  const { data, error } = useRequests();
  const rows = (data ?? []).filter((r) => filter === "ALL" || r.cacheStatus === filter);

  return (
    <>
      <PageHeader
        title="Requests"
        description="Every call through the proxy, newest first. Prompts are shown after redaction."
        actions={
          <div className="flex rounded-lg border bg-card p-0.5">
            {FILTERS.map((f) => (
              <Link
                key={f}
                to="/requests"
                search={f === "ALL" ? {} : { status: f }}
                className={cn(
                  "rounded-md px-3 py-1 font-mono text-xs transition-colors",
                  f === filter
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {f}
              </Link>
            ))}
          </div>
        }
      />
      <SourceNotice error={error} />

      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Time</th>
                <th className="px-3 py-2.5 font-medium">Prompt</th>
                <th className="px-3 py-2.5 font-medium">Model</th>
                <th className="px-3 py-2.5 font-medium">Cache</th>
                <th className="px-3 py-2.5 text-right font-medium">Latency</th>
                <th className="px-3 py-2.5 text-right font-medium">Tokens</th>
                <th className="px-5 py-2.5 text-right font-medium">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-muted/40">
                  <td className="tabular whitespace-nowrap px-5 py-2.5 font-mono text-xs text-muted-foreground">
                    {clock(r.timestamp)}
                  </td>
                  <td className="max-w-[320px] px-3 py-2.5">
                    <p className="truncate">{r.promptPreview}</p>
                    {r.redactions.length > 0 ? (
                      <p className="mt-0.5 font-mono text-[11px] text-warning">
                        {r.redactions.length} redacted · {r.redactions.join(", ")}
                      </p>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs">{r.model}</td>
                  <td className="px-3 py-2.5">
                    <CacheBadge status={r.cacheStatus} /> {r.statusCode >= 400 && r.statusCode}
                  </td>
                  <td className="tabular px-3 py-2.5 text-right text-xs">{ms(r.latencyMs)}</td>
                  <td className="tabular px-3 py-2.5 text-right text-xs text-muted-foreground">
                    {r.promptTokens + r.completionTokens}
                  </td>
                  <td className="tabular px-5 py-2.5 text-right text-xs font-medium">
                    {r.cacheStatus === "HIT" ? (
                      <span className="text-success">saved {usd(r.savedUsd)}</span>
                    ) : (
                      usd(r.costUsd)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data && rows.length === 0 ? <EmptyRow>No requests match this filter.</EmptyRow> : null}
        {!data && !error ? <EmptyRow>Loading requests…</EmptyRow> : null}
      </Panel>
    </>
  );
}
