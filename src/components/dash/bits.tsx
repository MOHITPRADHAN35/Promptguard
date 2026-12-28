import { Link } from "@tanstack/react-router";
import { AlertTriangle, Info } from "lucide-react";
import type { ReactNode } from "react";

import { useProxyConfig } from "@/hooks/use-proxy";
import type { CacheStatus, GuardrailEvent } from "@/lib/proxy/types";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {actions}
    </div>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-xl border bg-card shadow-card", className)}>{children}</section>
  );
}

export function PanelTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-5 pt-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  note,
  tone = "default",
  loading,
}: {
  label: string;
  value: string;
  note: string;
  tone?: "default" | "success" | "warning" | "danger";
  loading?: boolean;
}) {
  const tones = {
    default: "text-foreground",
    success: "text-success",
    warning: "text-warning",
    danger: "text-danger",
  } as const;
  return (
    <Panel className="p-5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {loading ? (
        <div className="mt-3 h-8 w-24 animate-pulse rounded-md bg-muted" />
      ) : (
        <p className={cn("tabular mt-2 text-3xl font-semibold tracking-tight", tones[tone])}>
          {value}
        </p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">{note}</p>
    </Panel>
  );
}

const pill = "inline-flex items-center rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium";

export function CacheBadge({ status }: { status: CacheStatus }) {
  const styles: Record<CacheStatus, string> = {
    HIT: "bg-success-soft text-success",
    ERROR: "bg-danger-soft text-danger",
    MISS: "bg-muted text-muted-foreground",
    BLOCKED: "bg-danger-soft text-danger",
  };
  return <span className={cn(pill, styles[status])}>{status}</span>;
}

export function TypeBadge({ type }: { type: GuardrailEvent["type"] }) {
  return (
    <span
      className={cn(
        pill,
        type === "PROMPT_INJECTION" ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning",
      )}
    >
      {type}
    </span>
  );
}

/** Tells the viewer where the numbers come from, or why they are missing. */
export function SourceNotice({ error }: { error: Error | null }) {
  const { config, connected } = useProxyConfig();
  if (error) {
    return (
      <div className="mb-5 flex items-start gap-3 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
        <p className="min-w-0">
          <span className="font-medium">Can't load data from {config.baseUrl}.</span>{" "}
          <span className="text-muted-foreground">{error.message}</span>{" "}
          <Link to="/connect" className="font-medium text-danger underline underline-offset-2">
            Check connection
          </Link>
        </p>
      </div>
    );
  }
  if (connected) return null;
  return (
    <div className="mb-5 flex items-start gap-3 rounded-xl border bg-accent/60 px-4 py-3 text-sm">
      <Info className="mt-0.5 size-4 shrink-0 text-accent-foreground" />
      <p className="min-w-0">
        <span className="font-medium">You're looking at sample data.</span>{" "}
        <span className="text-muted-foreground">Point the dashboard at your proxy to see real traffic.</span>{" "}
        <Link to="/connect" className="font-medium text-primary underline underline-offset-2">
          Connect your proxy
        </Link>
      </p>
    </div>
  );
}

export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="px-5 py-10 text-center text-sm text-muted-foreground">{children}</p>;
}
