# PUMP studio RGS

This is a standalone, single-operator PUMP sandbox. The studio runs the HTTP service, generates one shared two-directional market, owns the SQLite database, and settles play credits. A hosted RGS subscription is unnecessary. The unit is USD_PLAY, with 100 cents per play dollar. A new operator player ID receives 250,000 sandbox cents once. Relaunching that ID resumes its existing wallet.

## Start locally

Use Node 22.13+ or newer with built-in node:sqlite. From the source checkout, first run `npm install` and `npm run build:table`. The CI artifact **PUMP-RGS-sandbox** already includes the built UI and all runtime code. Extract the artifact and run the commands below in its top-level folder. The built service has zero third-party runtime dependencies.

For a local demo, run **npm run sandbox**. The server prints two player links and creates its own temporary operator key. Open one link in a normal browser window and the other in a private window. Press Enter in Terminal to issue new one-minute links. Ctrl-C stops the service. Starting it again from the same directory resumes both wallets.

## Operator API mode

Use this mode to exercise the integration API with your own key. Stop the local demo first. In one terminal, run the following commands.

```sh
export RGS_OPERATOR_KEY="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")"
npm run rgs &
npm run rgs:launch -- player-001
```

Wait for “PUMP sandbox RGS listening” before requesting the link. Open the printed URL in a browser within 60 seconds. To test two players on the same round, issue a second link for player-002 and open it in another browser profile or private window. The browser needs a top-level launch on the RGS origin. The launch script consumes the fragment token and navigates to the game. A session lasts 24 hours.

The default bind address is 127.0.0.1:4180 and the default data directory is .pump-rgs. To stop the process when using the commands above, run `fg` then Ctrl-C. For a shared staging environment, configure RGS_HOST, RGS_PORT, RGS_PUBLIC_ORIGIN, RGS_DATA_DIR and RGS_OPERATOR_KEY. Terminate HTTPS at your reverse proxy and preserve the public Host header when forwarding to the private Node listener. Use a persistent local disk and one service instance per database. Keep the directory outside the web root. A restart with the same directory restores sessions, the current market, balances and outstanding bets.

## Integration contract

| Endpoint | Caller and contract |
| --- | --- |
| POST /rgs/v1/operator/launch | Operator server, Authorization: Bearer KEY and JSON {"playerId":"player-001"}. Returns 201 with launchUrl and expiresInSeconds. Treat the URL as a one-use credential. |
| POST /rgs/v1/session | Browser launch page, JSON {"token":"..."}. Consumes a grant once and sets an HttpOnly session cookie. Public HTTPS origins get the Secure flag. |
| GET /api/pump | Player cookie. Returns the shared round ID, phase, signed quote, own ticket, own wallet and recent settled rounds. |
| POST /api/pump | Player cookie and JSON. Send a unique command id, roundId and type. Place requires side, amount in play dollars, autoEnabled and autoCashout. Cancel and cashout require side. Leak requires tier 1 or 2. |
| GET /rgs/v1/operator/transactions?after=0&limit=100 | Authenticated operator. Returns the ordered ledger, currency and nextAfter. Save the last processed movement ID and use it as the exclusive after cursor. Maximum 500 rows per response. |
| GET /health | Process liveness. |

Accepted commands return the latest player view. Retrying the same ID and terms returns the current view without repeating the action, even after reconnect or restart. Reusing an ID with different terms gives 409. Application declines are recorded and retain their status on replay. Use a new ID for a new decision. The client must never submit elapsed time, a balance, or a claimed payout as authoritative.

One player may hold one side per round. A cancellation during betting refunds the debit and permits a replacement order. Cash-out always uses the server clock. Automatic targets settle at the first touch on the chosen side even if the browser is offline. The terminal burn closes unpaid positions. Each signal tier has one private signal per round, shared with buyers. Opening credits, stakes, refunds, signals, losses and gross payouts appear as separate movements with integer-cent deltas and the balance after the movement. Ledger IDs define processing order. Auto settlement timestamps record the actual earlier hit time.

## Recovery and validation

SQLite WAL with FULL synchronization and write transactions commits wallet changes, ticket changes, and accepted command IDs together. The RGS saves the private market before it accepts bets. On startup it resolves all overdue targets against that same market before it closes an expired round or admits new bets. It skips unplayed downtime instead of inventing historical wagering rounds. Server-clock high-water marks prevent a persisted betting window from reopening after a backward clock change. Keep the host clock synchronized.

From the source tree run `npm test`. The RGS tests include two players cashing out on opposite sides, an unpaid manual loss, duplicate commands across database handles, insufficient funds, paid hints, launch expiry and recovery. CI also launches the built service in Chrome, places and cancels a bet, buys a hint, kills the server and checks the restored session, balance and transaction feed.

For a cold backup, shut the service down cleanly and copy the entire private data directory. Restore into a separate directory, set RGS_DATA_DIR to that copy and start the same version. Round models are versioned. The server rejects an unknown active model. Database records include private future outcomes and player identifiers. Restrict backups and filesystem access accordingly.

## Before a real-money pilot

This release uses a studio-controlled play wallet. An operator-specific wallet protocol, delivery and reconciliation of external financial transactions, operator authentication and commercial onboarding must be integrated for the selected partner. Multi-tenant isolation, high availability, load and recovery validation, independent security review and applicable lab/regulatory approval remain separate production work. This sandbox has no payment, deposit or withdrawal facilities.
