# PUMP play-money demo

PUMP has one shared signed market. A player backs Pump or Dump before betting closes. Either side can cross its target before the burn. The round, first-hit settlement, Insider Leak and cash rounding use the same game logic across the demo modes.

## Run

Use Node.js 22.12+ and install the dependencies with `npm install`.

| Command | Mode |
| --- | --- |
| `npm run dev` | Vite UI with the shared Node demo table at `/api/pump` |
| `npm run build:table` then `npm run preview` | Preview the built UI with the shared Node demo table |
| `npm run build` | Static, browser-local replay demo for GitHub Pages |
| `npm test` | Market, settlement and HTTP handler regression tests, using Node alone |
| `npm run audit:rtp` | Reproduce the 10-million-round paired auto-cash-out simulation |

The shared demo table generates private rounds, accepts one ticket per session per round, timestamps manual cash-outs on receipt, and settles auto targets when a client disconnects. It keeps play balances and round history in memory. Restarting the process clears them. A real-money deployment requires durable accounting, authenticated operator integration, recovery and independent review. The Pages build is deliberately a local replay and exposes its seed.

The [math specification](docs/directional-rtp.md) gives the transition probabilities, expected returns and settlement rules. The [audit counts](docs/rtp-audit.json) include the capped tail.

## Studio-owned RGS sandbox

Run `npm run build:table` followed by `npm run sandbox` to get two local launch links. For a persistent multiplayer table, use the [RGS setup and operator API](docs/RGS.md). It serves the built PUMP client, issues operator launch links, and keeps wallets, commands and round settlement in SQLite across process restarts. CI produces a runnable package named PUMP-RGS-sandbox.
