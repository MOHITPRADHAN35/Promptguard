import { useQuery } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import { useMemo, useSyncExternalStore } from "react";

import { getEvents, getRequests, getStats } from "@/lib/proxy/client";
import { parseConfig, readRawConfig, subscribeConfig } from "@/lib/proxy/config";
import type { Range } from "@/lib/proxy/types";

/** The saved connection. Empty on the server and until one is saved. */
export function useProxyConfig() {
  const raw = useSyncExternalStore(subscribeConfig, readRawConfig, () => "");
  const config = useMemo(() => raw ? parseConfig(raw) : {baseUrl: window.location.origin, adminKey: ""}, [raw]);
  return { config, connected: config.baseUrl !== "" };
}

const REFRESH_MS = 15000;

export function useStats(range: Range) {
  const hydrated = useHydrated();
  const { config, connected } = useProxyConfig();
  return useQuery({
    queryKey: ["proxy", config.baseUrl, sessionStorage.getItem("pg-view"), "stats", range],
    queryFn: () => getStats(config, range),
    enabled: hydrated,
    refetchInterval: connected ? REFRESH_MS : false,
    retry: false,
  });
}

export function useRequests() {
  const hydrated = useHydrated();
  const { config, connected } = useProxyConfig();
  return useQuery({
    queryKey: ["proxy", config.baseUrl, sessionStorage.getItem("pg-view"), "requests"],
    queryFn: () => getRequests(config),
    enabled: hydrated,
    refetchInterval: connected ? REFRESH_MS : false,
    retry: false,
  });
}

export function useEvents() {
  const hydrated = useHydrated();
  const { config, connected } = useProxyConfig();
  return useQuery({
    queryKey: ["proxy", config.baseUrl, sessionStorage.getItem("pg-view"), "events"],
    queryFn: () => getEvents(config),
    enabled: hydrated,
    refetchInterval: connected ? REFRESH_MS : false,
    retry: false,
  });
}
