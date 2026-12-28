import { Link, useLocation } from "@tanstack/react-router";
import {
  Activity,
  FlaskConical,
  LayoutDashboard,
  PlugZap,
  ShieldCheck,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getHealth } from "@/lib/proxy/client";
import type { ReactNode } from "react";

import { useProxyConfig } from "@/hooks/use-proxy";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/playground", label: "Playground", icon: FlaskConical },
  { to: "/requests", label: "Requests", icon: Activity },
  { to: "/guardrails", label: "Guardrails", icon: ShieldCheck },
  { to: "/connect", label: "Connect", icon: PlugZap },
] as const;

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
        <ShieldCheck className="size-4.5" strokeWidth={2.2} />
      </span>
      <span className="text-[15px] font-semibold tracking-tight">
        Promptguard
      </span>
    </Link>
  );
}

function ConnectionPill() {
  const { config, connected } = useProxyConfig();
  return (
    <Link
      to="/connect"
      className="flex items-center gap-2.5 rounded-lg border bg-card px-3 py-2.5 text-left transition-colors hover:border-ring/50"
    >
      <span
        className={cn(
          "size-2 shrink-0 rounded-full",
          connected ? "bg-success" : "bg-warning",
        )}
      />
      <span className="min-w-0">
        <span className="block text-xs font-medium">
          {connected ? "Connected" : "Sample data"}
        </span>
        <span className="block truncate font-mono text-[11px] text-muted-foreground">
          {connected
            ? config.baseUrl.replace(/^https?:\/\//, "")
            : "No proxy connected"}
        </span>
      </span>
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { config, connected } = useProxyConfig();
  const path = useLocation().pathname;
  const health = useQuery({
    queryKey: ["proxy", config.baseUrl, "health"],
    queryFn: () => getHealth(config),
    enabled: connected,
    refetchInterval: 15000,
    retry: false,
  });
  return (
    <div className="min-h-screen md:grid md:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r bg-sidebar px-4 py-5 md:flex">
        <div className="px-1.5">
          <Logo />
        </div>
        <nav className="mt-8 flex flex-col gap-0.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: true }}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:font-medium data-[status=active]:text-foreground data-[status=active]:shadow-card"
            >
              <Icon className="size-4" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto">
          <ConnectionPill />
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur-sm md:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Logo />
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
            {NAV.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                activeOptions={{ exact: true }}
                className="shrink-0 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground data-[status=active]:bg-accent data-[status=active]:font-medium data-[status=active]:text-accent-foreground"
              >
                {label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-9">
          {connected && !path.includes("/playground") && health.data?.mode && (
            <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-muted px-4 py-3 text-sm">
              {(sessionStorage.getItem("pg-view") || health.data.mode) ===
              "simulation" ? (
                <>
                  <strong>Local simulation</strong>
                  <span>Replies and costs are simulated.</span>
                </>
              ) : (
                <strong>Live provider activity</strong>
              )}
              <Link to="/playground" className="ml-auto font-medium underline">
                Open playground →
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
