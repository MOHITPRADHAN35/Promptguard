import { createFileRoute, Link } from "@tanstack/react-router";

import {
  CacheBadge,
  EmptyRow,
  PageHeader,
  Panel,
  PanelTitle,
  SourceNotice,
  StatCard,
  TypeBadge,
} from "@/components/dash/bits";
import { SpendChart } from "@/components/dash/spend-chart";
import { useEvents, useRequests, useStats } from "@/hooks/use-proxy";
import { compact, ms, percent, timeAgo, usd } from "@/lib/format";
import { RANGES, type Range } from "@/lib/proxy/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { range?: Range } => {
    const range = RANGES.find((r) => r === search["range"]);
    return range ? { range } : {};
  },
  head: () => ({
    meta: [
      { title: "Overview — Promptguard" },
      {
        name: "description",
        content: "AI spend, money saved by cache, hit rate, latency and blocked leaks at a glance.",
      },
      { property: "og:title", content: "Overview — Promptguard" },
      {
        property: "og:description",
        content: "AI spend, money saved by cache, hit rate, latency and blocked leaks at a glance.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Overview,
});

const RANGE_LABEL: Record<Range, string> = {
  today: "current UTC day",
  "24h": "last 24 hours",
  "7d": "last 7 days",
  "30d": "last 30 days",
};

function Overview() {
  const range = Route.useSearch().range ?? "today";
  const stats = useStats(range);
  const requests = useRequests();
  const events = useEvents();
  const s = stats.data;
  const loading = !s && !stats.error;
  const dash = "—";
  const topSpend = Math.max(...(s?.models.map((m) => m.spendUsd) ?? [0]), 0.000001);

  return (
    <>
      <PageHeader
        title="Overview"
        description={`What your AI traffic cost, and what the proxy saved, in the ${RANGE_LABEL[range]}.`}
        actions={
          <div className="flex rounded-lg border bg-card p-0.5">
            {RANGES.map((r) => (
              <Link
                key={r}
                to="/"
                search={{ range: r }}
                className={cn(
                  "rounded-md px-3 py-1 font-mono text-xs transition-colors",
                  r === range
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {r === "today" ? "Today" : r}
              </Link>
            ))}
          </div>
        }
      />
      <SourceNotice error={stats.error} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total spend"
          value={s ? usd(s.spendUsd) : dash}
          note={s ? `${compact(s.requests)} requests` : "No data"}
          loading={loading}
        />
        <StatCard
          label="Saved by cache"
          value={s ? usd(s.savedUsd) : dash}
          note={s ? `${percent(s.savedUsd, s.savedUsd + s.spendUsd)} of what you would have paid` : "No data"}
          tone="success"
          loading={loading}
        />
        <StatCard
          label="Cache hit rate"
          value={s ? percent(s.cacheHits, s.cacheEligible ?? s.requests) : dash}
          note={s ? `${compact(s.cacheHits)} ${s.cacheHits === 1 ? "answer" : "answers"} served from cache` : "No data"}
          loading={loading}
        />
        <StatCard
          label="Leaks stopped"
          value={s ? compact(s.redactions + s.blocked) : dash}
          note={s ? `${compact(s.redactions)} redacted · ${compact(s.blocked)} blocked` : "No data"}
          tone="warning"
          loading={loading}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <PanelTitle title="Spend vs. saved" hint="USD" />
          <div className="px-3 pb-4 pt-4">
            {s ? (
              <SpendChart data={s.timeseries} range={range} />
            ) : (
              <div className="h-64 animate-pulse rounded-lg bg-muted/60" />
            )}
          </div>
        </Panel>

        <div className="grid gap-4">
          <Panel>
            <PanelTitle title="Latency" />
            <dl className="grid grid-cols-3 gap-2 px-5 pb-5 pt-4">
              {[
                { k: "Average", v: s ? ms(s.avgLatencyMs) : dash },
                { k: "p95", v: s ? ms(s.p95LatencyMs) : dash },
                { k: "Cached", v: s ? ms(s.cachedLatencyMs) : dash },
              ].map((x) => (
                <div key={x.k}>
                  <dt className="text-xs text-muted-foreground">{x.k}</dt>
                  <dd className="tabular mt-1 text-lg font-semibold">{x.v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel>
            <PanelTitle title="Spend by model" />
            <ul className="space-y-3 px-5 pb-5 pt-4">
              {(s?.models ?? []).map((m) => (
                <li key={m.model}>
                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="truncate font-mono">{m.model}</span>
                    <span className="tabular font-medium">{usd(m.spendUsd)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(3, (m.spendUsd / topSpend) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
              {s && s.models.length === 0 ? (
                <li className="text-sm text-muted-foreground">No model usage yet.</li>
              ) : null}
            </ul>
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <div className="flex items-baseline justify-between px-5 pt-5">
            <h2 className="text-sm font-semibold">Recent requests</h2>
            <Link to="/requests" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          <ul className="mt-3 divide-y">
            {(requests.data ?? []).slice(0, 6).map((r) => (
              <li
                key={r.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate">{r.promptPreview}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                    {r.model} · {timeAgo(r.timestamp)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="tabular hidden text-xs text-muted-foreground sm:inline">
                    {ms(r.latencyMs)}
                  </span>
                  <span className="tabular w-16 text-right text-xs font-medium">
                    {usd(r.costUsd)}
                  </span>
                  <CacheBadge status={r.cacheStatus} />
                </div>
              </li>
            ))}
          </ul>
          {requests.data?.length === 0 ? <EmptyRow>No requests yet.</EmptyRow> : null}
        </Panel>

        <Panel>
          <div className="flex items-baseline justify-between px-5 pt-5">
            <h2 className="text-sm font-semibold">Latest leaks stopped</h2>
            <Link to="/guardrails" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          <ul className="mt-3 divide-y">
            {(events.data ?? []).slice(0, 6).map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <TypeBadge type={e.type} />
                <span className="text-xs text-muted-foreground">{timeAgo(e.timestamp)}</span>
              </li>
            ))}
          </ul>
          {events.data?.length === 0 ? <EmptyRow>Nothing caught yet.</EmptyRow> : null}
        </Panel>
      </div>
    </>
  );
}
