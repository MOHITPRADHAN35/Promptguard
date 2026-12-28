# Promptguard

**A self-hosted proxy for OpenAI-compatible text chat.** Mask sensitive details before forwarding a prompt, reuse identical requests through Redis, and see the cost of each response in a React dashboard.

[![Watch the 55-second Promptguard demo with audio and English captions](docs/demo.gif)](https://mohitpradhan35.github.io/Promptguard/)

**[Watch the 55-second film with sound](https://mohitpradhan35.github.io/Promptguard/)** · [Download MP4](https://raw.githubusercontent.com/MOHITPRADHAN35/Promptguard/main/docs/launch.mp4) · [Quick start](#quick-start) · [Architecture](#architecture) · [Configuration](#configuration)

## Quick start

Install Git and Docker with Docker Compose, then run the following commands.

```sh
git clone https://github.com/MOHITPRADHAN35/Promptguard.git
cd Promptguard
docker compose up -d --build
```

Open the [Playground](http://localhost:8080/dashboard/playground). **No provider key is needed for simulation.** The compiled dashboard ships with the project. Docker starts FastAPI and Redis, and SQLite stores metrics in a named volume.

If port 8080 is busy, add `PROXY_PORT=8081` to a file named `.env` in the project root. Run `docker compose up -d` again and open [port 8081](http://localhost:8081/dashboard/playground), as shown in the film.

### Try it in the browser

| Action | What to look for |
| --- | --- |
| **Redact PII** | Compare the original payment question with the email and API key placeholders. |
| **Repeat request** | The first request on a fresh cache shows `MISS`. Repeating it shows `HIT` and $0 additional model cost. |
| **Track cost** | Inspect the token count, latency and estimated spend for one response. |
| **Cache ×2** | Send the same request twice automatically. Select either result to inspect its pipeline. |
| **Block injection** | See HTTP 400 and the skipped cache and model stages. |

Choose **New chat** for a fresh simulation cache. The request log stays intact. The [Overview](http://localhost:8080/dashboard) refreshes every 15 seconds and separates live metrics from simulation.

> Simulation uses the actual guardrails, Redis and SQLite. The simulator returns scripted responses or echoes the cleaned message. It estimates tokens from word counts. The film shows a local demonstration, not a provider benchmark.

## Use the OpenAI Python SDK

Install the client with `python -m pip install openai`. Point its base URL at the proxy and supply the app's virtual key. This example works against the default simulation.

```python
import os
from openai import OpenAI

client = OpenAI(
    api_key=os.getenv("VIRTUAL_KEY", "my-app-virtual-key"),
    base_url="http://localhost:8080/v1",
)

for _ in range(2):
    response = client.chat.completions.with_raw_response.create(
        model="gpt-4o-mini",
        messages=[{
            "role": "user",
            "content": "Summarize why payment failed for rahul@example.com using key sk-live-987654",
        }],
    )
    print(response.headers["X-Cache"], response.headers["X-Cost-USD"])
    print(response.parse().choices[0].message.content)
```

The proxy rewrites the example before cache lookup. The sample email and key are fictional.

```text
Summarize why payment failed for [EMAIL_REDACTED] using key [API_KEY_REDACTED]
```

## Architecture

```mermaid
flowchart TD
    A[OpenAI SDK] -->|Virtual key| P[FastAPI proxy]
    B[React Playground] -->|Local demo or live request| P
    P --> G{Guardrails}
    G -->|Injection detected| X[HTTP 400]
    G -->|Masked messages| R{Redis lookup}
    R -->|Hit| C[Cached response]
    R -->|Miss or unavailable| M[AI provider or local simulator]
    M -->|Cache successful reply when enabled| R
    M --> U[Token usage and cost estimate]
    C --> U
    X --> L[(SQLite request log)]
    U --> L
    U --> O[Reply to caller]
    L -->|FastAPI metrics endpoints| D[React dashboard]
```

- **Guardrails** scan all messages for common injection phrases, emails, phone numbers, card-like numbers and keys with `sk-`, `ghp_` or `AKIA` prefixes.
- **Exact caching** uses a digest of the cleaned conversation, model, generation options, provider, credentials, mode and demo namespace. A changed prompt or history can produce a miss. If Redis is unavailable, the proxy continues without the cache.
- **Cost estimates** use reported input and output tokens multiplied by the configured rates per million tokens. A hit records the avoided estimate as savings. The hit rate divides hits by successful hits plus misses, excluding blocks and errors.

## Configuration

**Live calls can incur charges.** For a browser-only test on the default local installation, choose **Live provider** and enter an OpenAI API key in the masked field. The local proxy uses it for the upstream request. Leaving the Playground or choosing Simulation clears the field. This does not switch SDK traffic to live mode.

For server-side use, copy [`.env.example`](.env.example) to `.env`, set the values below, then run `docker compose up -d`. Keep the provider key on the server. With a provider configured, use the virtual key in both the Playground and your application. Supply it to the Python process separately through its environment.

| Variable | Default | Purpose |
| --- | --- | --- |
| `UPSTREAM_KEY` | Empty | Enables live SDK requests when set. |
| `VIRTUAL_KEY` | `my-app-virtual-key` | Replace this simulation key with a private random value before enabling live mode. |
| `ADMIN_KEY` | Empty | Protects dashboard API routes. Enter a separate key under **Connect**. |
| `UPSTREAM_URL` | `https://api.openai.com/v1` | One OpenAI-compatible base URL, without the chat endpoint. |
| `MODEL_PRICES` | Example rates | JSON map from model ID to input and output USD per million tokens. This also sets the model allowlist. |
| `CACHE_TTL` | `3600` | Seconds before cached responses expire. Set to `0` to disable caching. |
| `LOG_PREVIEWS` | `true` | Set to `false` to omit cleaned prompt previews from SQLite. |
| `PROXY_PORT` | `8080` | Host port bound to the loopback interface. |

Replace the example rates with your provider’s prices. Discounts, tiered charges and provider-side cache pricing can change the final bill.

## API reference

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/v1/chat/completions` | Text chat with bearer virtual key |
| POST | `/api/playground` | Local browser demo with streamed pipeline events |
| GET | `/health` | Server mode, version and configured models |
| GET | `/api/stats?range=today` | Spend, savings, latency and activity for today in UTC, `24h`, `7d` or `30d` |
| GET | `/api/requests?limit=100` | Latest requests, up to 500 |
| GET | `/api/guardrails/events?limit=100` | Redaction and block events, up to 500 |

The chat endpoint supports non-streaming text messages with `role` and `content`. It accepts up to 256 messages and a 128 KiB request body. Tools, images and streaming model replies are unsupported. See [gateway.py](gateway.py) for the numeric generation options.

## Privacy and limitations

- Pattern matching can miss sensitive information and block legitimate text. Use fictional prompts in demos. The browser displays the original message.
- Cleaned previews can still include sensitive text. SQLite retains logs across restarts. Redis stores model replies, which can contain private data.
- Different prompts can become identical after masking. Keep users with different data permissions in separate deployments, or disable caching for personalized answers.
- The default dashboard has no admin key. Keep it local. Before exposing a service, review authentication, TLS, rate limits, data retention and tenant isolation.

## Development

[FastAPI gateway](gateway.py) · [SQLite metrics](metrics.py) · [React routes](src/routes) · [Backend tests](test_gateway.py)

Run the backend tests in a Python 3.13 virtual environment. They use temporary SQLite storage and mock the provider and cache.

```sh
python -m pip install -r requirements.txt
python -m unittest -v
```

For frontend changes, use Node.js 22.23 or compatible. Rebuild the dashboard and include the updated `dist/` files when committing UI changes.

```sh
npm ci
npm test
npx tsc --noEmit
npm run build
docker compose up -d --build
```

Stop the services with `docker compose down`. This preserves the SQLite volume.

## Contributors

<table>
  <tr>
    <td align="center" width="180">
      <a href="https://github.com/MOHITPRADHAN35">
        <img src="https://avatars.githubusercontent.com/u/167631114?v=4&amp;s=200" width="100" height="100" alt="MOHITPRADHAN35 on GitHub"><br>
        <strong>@MOHITPRADHAN35</strong>
      </a>
    </td>
    <td align="center" width="180">
      <a href="https://github.com/Aditya-ha11">
        <img src="https://avatars.githubusercontent.com/u/184802629?v=4&amp;s=200" width="100" height="100" alt="Aditya-ha11 on GitHub"><br>
        <strong>@Aditya-ha11</strong>
      </a>
    </td>
  </tr>
</table>

## License

The proxy implementation uses the [MIT license](LICENSE). The supplied frontend and third-party dependencies retain their respective licenses.
