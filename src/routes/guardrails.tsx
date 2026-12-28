import { createFileRoute } from "@tanstack/react-router";

import {
  EmptyRow,
  PageHeader,
  Panel,
  SourceNotice,
  StatCard,
  TypeBadge,
} from "@/components/dash/bits";
import { useEvents } from "@/hooks/use-proxy";
import { clock, timeAgo } from "@/lib/format";
import type { GuardrailEvent } from "@/lib/proxy/types";

export const Route = createFileRoute("/guardrails")({
  head: () => ({
    meta: [
      { title: "Guardrails — Promptguard" },
      {
        name: "description",
        content: "Emails, keys, cards and prompt injections the proxy stopped before they left your server.",
      },
      { property: "og:title", content: "Guardrails — Promptguard" },
      {
        property: "og:description",
        content: "Emails, keys, cards and prompt injections the proxy stopped before they left your server.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Guardrails,
});

const RULES: { type: GuardrailEvent["type"]; label: string; does: string }[] = [
  { type: "EMAIL", label: "Email addresses", does: "Replaced with [EMAIL_REDACTED]" },
  { type: "API_KEY", label: "API keys (sk-, ghp_, AKIA)", does: "Replaced with [API_KEY_REDACTED]" },
  { type: "PHONE", label: "Phone numbers", does: "Replaced with [PHONE_REDACTED]" },
  { type: "CREDIT_CARD", label: "Credit card numbers", does: "Replaced with [CREDIT_CARD_REDACTED]" },
  { type: "PROMPT_INJECTION", label: "Prompt injection", does: "Request blocked with a 400 error" },
];

function Guardrails() {
  const { data, error } = useEvents();
  const events = data ?? [];
  const loading = !data && !error;
  const count = (type: GuardrailEvent["type"]) => events.filter((e) => e.type === type).length;
  const redacted = events.filter((e) => e.action === "REDACTED").length;
  const blocked = events.filter((e) => e.action === "BLOCKED").length;

  return (
    <>
      <PageHeader
        title="Guardrails"
        description="Pattern matches are masked before caching and forwarding. Events show only the rule and request metadata."
      />
      <SourceNotice error={error} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Recent events"
          value={data ? String(events.length) : "—"}
          note="In the latest activity"
          loading={loading}
        />
        <StatCard
          label="Redacted"
          value={data ? String(redacted) : "—"}
          note="Masked before cache lookup"
          tone="warning"
          loading={loading}
        />
        <StatCard
          label="Blocked"
          value={data ? String(blocked) : "—"}
          note="Rejected before reaching a model"
          tone="danger"
          loading={loading}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2 overflow-hidden">
          <h2 className="px-5 pt-5 text-sm font-semibold">Event log</h2>
          <ul className="mt-3 divide-y">
            {events.map((e) => (
              <li
                key={e.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-2.5 text-sm"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                  <TypeBadge type={e.type} />
                  <span className="text-muted-foreground">
                    {e.action === "BLOCKED" ? "Request blocked" : "Redacted from prompt"}
                  </span>
                  <span className="truncate font-mono text-[11px] text-muted-foreground">
                    {e.model} · {e.requestId}
                  </span>
                </div>
                <span
                  className="tabular shrink-0 font-mono text-xs text-muted-foreground"
                  title={clock(e.timestamp)}
                >
                  {timeAgo(e.timestamp)}
                </span>
              </li>
            ))}
          </ul>
          {data && events.length === 0 ? <EmptyRow>Nothing caught yet.</EmptyRow> : null}
          {loading ? <EmptyRow>Loading events…</EmptyRow> : null}
        </Panel>

        <Panel className="self-start">
          <h2 className="px-5 pt-5 text-sm font-semibold">What the proxy looks for</h2>
          <ul className="mt-3 divide-y">
            {RULES.map((r) => (
              <li key={r.type} className="flex items-start justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{r.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{r.does}</p>
                </div>
                <span className="tabular shrink-0 text-sm font-semibold">{count(r.type)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
