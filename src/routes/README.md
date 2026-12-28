# Dashboard routes

The React client uses TanStack Router under the /dashboard base path. FastAPI serves the compiled app on direct navigation, including deep links.

| File | Browser path | Purpose |
| --- | --- | --- |
| index.tsx | /dashboard | Usage, cost and latency |
| playground.tsx | /dashboard/playground | Local simulation and live chat |
| requests.tsx | /dashboard/requests | Request log |
| guardrails.tsx | /dashboard/guardrails | Rule matches and blocked requests |
| connect.tsx | /dashboard/connect | Dashboard connection settings and SDK examples |

The root component in __root.tsx supplies the shared navigation and query client. See [the proxy client](../lib/proxy/client.ts) for data access and [the API types](../lib/proxy/types.ts) for the dashboard contract.
