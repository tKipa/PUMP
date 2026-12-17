# PUMP Mobile V2 — implementation and audit handoff

## Status
Mobile-first source revision of the supplied Lovable project. Play-money demo only. Not built, browser-tested, deployed, certified, or production-ready. Original ZIP was not changed. The user requested portrait-first mobile design; landscape uses a two-column fallback. The original one-side-per-round rule and shared stake/auto controls were retained because the actual source conflicts with the brief's reference to two independent betting panels. No silent rule or math changes.

## Delivered
- Rebuilt market stage: live SVG trajectory from existing points, pivot, numeric countdown, multiplier, crash state, sound button, keyboard chart inspection and original leak scenario.
- New charcoal design tokens, flat action surfaces, compact mobile header, demo balance, touch-oriented controls, safe-area insets, portrait-first layout and landscape layout.
- Kept existing bet placement/cancel/cash-out handlers, shared amount/auto controls, leak purchase, rules/settings, chat/poll, round history/trajectory, test mode and payoff history. Existing bot/leaderboard/chat activity now explicitly labeled simulated; no new fabricated activity.
- Removed all video/poster imports, preloads, media playback and unused source assets; removed nonfunctional music toggle. Kept synthesized game SFX and optional interface motion. Removed external font downloads.
- Reworded unsupported fairness guarantees and incorrect inactive-side cash-out rule to reflect the code. No mathematical or fairness-algorithm change.

## Changed files
`src/routes/index.tsx`, `src/routes/__root.tsx`, `src/styles.css`, `src/components/game/GameStage.tsx`, `BetPanel.tsx`, `HistoryBar.tsx`, `InfoTabs.tsx`, `ChatPanel.tsx`, `AGENTS.md`, and this handoff. Removed 31 unused asset files (see original archive for exact assets). Existing package/lock/config retained; no new runtime dependencies.

## Baseline findings (not fixed in this revision)
- `src/hooks/use-pump-game.ts`: browser state manages demo balance, bet lifecycle, cash-out, round generation and timing. `src/server.ts` is an SSR/error wrapper, not a game service. No database-backed wallet or real-time authoritative transport was supplied.
- `pendingSeed`, `nextOutcome` and the current seed are available in frontend state. Seed source is Math.random; `hashSeed` is a deterministic PRNG-derived 16-hex string, not a cryptographic commitment. The seed-lock feature is a local testing control. Do not expose such controls in any public real-money implementation.
- UI and hook enforce one side per round. Both directional action buttons remain. Shared amount and auto controls are not two independently funded simultaneous bets. Any change needs explicit product approval and new math/regression validation.
- Engine config HOUSE_EDGE=0.03; this is not proof of effective 97% RTP for the directional path, cash-out restrictions or optional paid leaks. Finite search and cap, timing and side-conditioned rules require independent math review. Leak sim is not a comprehensive RTP audit.
- Existing client-side state transitions and financial actions lack atomic/idempotent settlement; audit for stale refs, repeated clicks, mutable stakes during an active bet, background tab timing and concurrent cash-out/crash. Existing source also uses simulated bots and hardcoded leaderboard data. This revision did not change these mechanics.
- Original UI rules claimed inactive-side cash-outs return less; actual cashout handler rejects inactive side. Revised display to match implementation. Original avatar button has no implemented handler; unchanged.

## Validation performed
- Parsed 71 TypeScript/TSX files using TypeScript compiler parser; zero syntax diagnostics at the first validation pass (repeat after final changes).
- Byte-for-byte comparisons confirm `pump-engine.ts`, `leak-sim.ts`, and `use-pump-game.ts` unchanged.
- Deterministic sample comparison on 500 seeds: original/new rollRound, hashSeed, roundOutcome, and marketValue at five times per seed match. This checks parity, not fairness or RTP.
- Source check: no remaining references to deleted asset files. Dependency install could not complete because npm registry DNS resolution failed (EAI_AGAIN); no full build, type-check, visual/device test, or integration testing was possible.

## Remaining backend work — separate, gated milestone
Before production, define the approved game rules and payout model; obtain independent math/security review. Design a server-owned round lifecycle with audited randomness and a reviewed commit/reveal protocol; isolate secret outcomes from clients; use authenticated sessions, explicit transaction IDs, authoritative event ordering, atomic/idempotent ledger settlement, and state recovery. Define integration contracts and durable storage before implementation. This milestone is intentionally NOT claimed as delivered; infrastructure and approved rules are missing. Keep this revision a play-money demo only.

## Local QA checklist
Use the existing dependency lock and Lovable-compatible environment. Run install, build and lint, then launch locally. Test 320×568, 360×640, 390×844, 430×932 and landscape; verify safe areas, all controls, no horizontal scroll, chart readability, both directional buttons, one-side lock, cash-out, cancel, auto cash-out, leak purchase, settings, history, simulated chat, keyboard navigation, reduced motion, and test mode. Compare round outcomes and payouts against the original on matched seeds. Confirm no media requests and no console errors. Keep a separate branch and review changes before merging to the connected Lovable branch.
