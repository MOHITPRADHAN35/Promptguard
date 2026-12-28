import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { usd } from "@/lib/format";
import type { Range, StatsPoint } from "@/lib/proxy/types";

function tick(iso: string, range: Range) {
  const d = new Date(iso);
  return range === "24h" || range === "today"
    ? d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false })
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function SpendChart({ data, range }: { data: StatsPoint[]; range: Range }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="spend" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="saved" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 4" vertical={false} />
          <XAxis
            dataKey="t"
            tickFormatter={(v: string) => tick(v, range)}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
            minTickGap={36}
          />
          <YAxis
            tickFormatter={(v: number) => `$${v > 0 && v < 0.01 ? v.toExponential(1) : v < 1 ? v.toFixed(2) : v.toFixed(0)}`}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
            width={66}
          />
          <Tooltip
            cursor={{ stroke: "var(--border)" }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              return (
                <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-card">
                  <p className="mb-1.5 text-muted-foreground">{tick(String(label), range)}</p>
                  {payload.map((p) => (
                    <p key={String(p.dataKey)} className="tabular flex items-center gap-2">
                      <span className="size-2 rounded-full" style={{ background: p.color }} />
                      <span className="text-muted-foreground">{p.name}</span>
                      <span className="ml-auto pl-4 font-medium">{usd(Number(p.value))}</span>
                    </p>
                  ))}
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="savedUsd"
            name="Saved by cache"
            stroke="var(--chart-2)"
            strokeWidth={2}
            fill="url(#saved)"
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="spendUsd"
            name="Spend"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="url(#spend)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
