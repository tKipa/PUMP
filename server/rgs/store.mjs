import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { firstHit, drawMarket, quoteAt, resolveCashout, roundSummary } from "../../src/lib/directional-market.js";
import { BETTING_MS, CRASHED_MS, isValidStake, LEAK_TIERS, MAX_MULTIPLIER, generateLeak, settledPayout } from "../../src/lib/pump-engine.js";
import { stream } from "../entropy.mjs";
const MODEL = "pump-directional-v1";
const digest = token => createHash("sha256").update(token).digest("hex");
const nonce = () => randomBytes(32).toString("base64url");
const SESSION_MS = 86400000;
export class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}
function reject(status, message) { throw new ApiError(status, message); }
function orderValid(c) {
    return isValidStake(c.amount) && typeof c.autoEnabled === "boolean" &&
        Number.isFinite(c.autoCashout) && c.autoCashout >= 1.1 && c.autoCashout <= MAX_MULTIPLIER &&
        Math.abs(c.autoCashout * 100 - Math.round(c.autoCashout * 100)) < 1e-7;
}
export class RgsStore {
    constructor(path, { clock = () => performance.timeOrigin + performance.now(), nextMarket = () => drawMarket(stream()), rand = stream() } = {}) {
        this.db = new DatabaseSync(path);
        this.clock = clock;
        this.nextMarket = nextMarket;
        this.rand = rand;
        this.statements = new Map();
        this.db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL");
        const version = this.sql("PRAGMA user_version").get().user_version;
        if (version !== 0 && version !== 1)
            throw Error("Unsupported RGS database version");
        if (!version)
            this.atomic(() => this.db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8")));
        this.tick();
    }
    sql(query) {
        if (!this.statements.has(query))
            this.statements.set(query, this.db.prepare(query));
        return this.statements.get(query);
    }
    atomic(fn) {
        this.db.exec("BEGIN IMMEDIATE");
        try {
            const result = fn();
            this.db.exec("COMMIT");
            return result;
        }
        catch (e) {
            this.db.exec("ROLLBACK");
            throw e;
        }
    }
    now() {
        const time = this.clock();
        return this.sql("UPDATE metadata SET watermark=max(watermark,?) WHERE id=1 RETURNING watermark").get(time).watermark;
    }
    move(player, round, bet, kind, delta, time) {
        const a = this.sql("UPDATE accounts SET cents=cents+? WHERE player=? AND cents+?>=0 RETURNING cents")
            .get(delta, player, delta);
        if (!a)
            reject(409, "Insufficient play balance");
        this.sql("INSERT INTO movements(player,round_id,bet_id,kind,delta,at,balance_after) VALUES(?,?,?,?,?,?,?)")
            .run(player, round, bet, kind, delta, time, a.cents);
    }
    issue(player) {
        if (typeof player !== "string" || !/^[a-zA-Z0-9_.-]{1,100}$/.test(player))
            reject(400, "Invalid playerId");
        return this.atomic(() => {
            const now = this.now();
            if (this.sql("INSERT OR IGNORE INTO accounts(player) VALUES(?)").run(player).changes)
                this.move(player, null, null, "sandbox_opening", 250000, now);
            const token = nonce();
            this.sql("INSERT INTO grants VALUES(?,?,?)").run(digest(token), player, now + 60000);
            return token;
        });
    }
    exchange(token) {
        if (typeof token !== "string" || token.length !== 43)
            reject(401, "Invalid launch");
        return this.atomic(() => {
            const now = this.now();
            const g = this.sql("DELETE FROM grants WHERE digest=? AND expires>? RETURNING player").get(digest(token), now);
            if (!g)
                reject(401, "Expired or used launch");
            const session = nonce();
            this.sql("INSERT INTO sessions VALUES(?,?,?)").run(digest(session), g.player, now + SESSION_MS);
            return session;
        });
    }
    market(row) {
        // Include the serialized outcome in the cache key so a rolled-back insert
        // followed by reuse of its rowid cannot reuse the aborted market.
        if (row.market !== this.serialized) {
            this.cachedMarket = JSON.parse(row.market);
            this.serialized = row.market;
        }
        return this.cachedMarket;
    }
    pay(row, bet, multiplier, time) {
        const terms = JSON.parse(bet.terms);
        const cents = Math.round(100 * settledPayout(terms.amount, multiplier, bet.rounding));
        if (this.sql("UPDATE bets SET state='paid',multiplier=?,paid=? WHERE id=? AND state='open'")
            .run(multiplier, cents, bet.id).changes)
            this.move(bet.player, row.id, bet.id, "payout", cents, time);
    }
    advance(now) {
        let row = this.sql("SELECT * FROM rounds ORDER BY id DESC LIMIT 1").get();
        if (row && row.model !== MODEL)
            throw Error("Unsupported active round model");
        if (row && !row.history) {
            const market = this.market(row);
            const elapsed = now >= row.end ? market.durationMs : now - row.start;
            for (const bet of this.sql("SELECT * FROM bets WHERE round_id=? AND state='open' AND hit_time<=? ORDER BY hit_time,id").all(row.id, elapsed))
                this.pay(row, bet, JSON.parse(bet.terms).autoCashout, row.start + bet.hit_time);
            if (now >= row.end) {
                for (const bet of this.sql("UPDATE bets SET state='lost',paid=0 WHERE round_id=? AND state='open' RETURNING id,player").all(row.id))
                    this.move(bet.player, row.id, bet.id, "loss", 0, row.end);
                row.history = JSON.stringify(roundSummary(market, row.id, row.end));
                this.sql("UPDATE rounds SET history=? WHERE id=?").run(row.history, row.id);
            }
        }
        if (!row || now >= row.end + CRASHED_MS) {
            const market = this.nextMarket(), start = now + BETTING_MS;
            row = this.sql("INSERT INTO rounds(start,end,market,model) VALUES(?,?,?,?) RETURNING *")
                .get(start, start + market.durationMs, JSON.stringify(market), MODEL);
            this.sql("DELETE FROM grants WHERE expires<=?").run(now);
            this.sql("DELETE FROM sessions WHERE expires<=?").run(now);
        }
        return row;
    }
    tick() { this.atomic(() => this.advance(this.now())); }
    ticket(player, round) {
        return this.sql("SELECT * FROM bets WHERE round_id=? AND player=? AND state<>'cancelled'").get(round, player);
    }
    leak(player, round) {
        const s = this.sql("SELECT payload FROM purchases JOIN signals USING(round_id,tier) WHERE round_id=? AND player=?").get(round, player);
        return s ? JSON.parse(s.payload) : null;
    }
    act(player, row, c, now) {
        if (c.roundId !== row.id)
            reject(409, "Round changed");
        const bet = this.ticket(player, row.id);
        if (c.type === "cashout") {
            if (!bet || bet.state !== "open" || now < row.start || now >= row.end)
                reject(409, "No open cash-out");
            const terms = JSON.parse(bet.terms);
            if (terms.side !== c.side)
                reject(409, "Wrong side");
            const multiplier = resolveCashout(this.market(row), { ...terms, hitTime: bet.hit_time }, now - row.start, true);
            if (multiplier === null)
                reject(409, "Side is inactive");
            this.pay(row, bet, multiplier, now);
            return;
        }
        if (now >= row.start)
            reject(409, "Betting closed");
        if (c.type === "cancel") {
            if (!bet || bet.state !== "open" || JSON.parse(bet.terms).side !== c.side)
                reject(409, "No matching bet");
            this.sql("UPDATE bets SET state='cancelled' WHERE id=?").run(bet.id);
            this.move(player, row.id, bet.id, "refund", Math.round(JSON.parse(bet.terms).amount * 100), now);
        }
        else if (c.type === "place") {
            if (!["pump", "dump"].includes(c.side) || !orderValid(c))
                reject(400, "Invalid order");
            if (bet)
                reject(409, "One side per player per round");
            const { side, amount, autoEnabled, autoCashout } = c;
            const hit = autoEnabled ? firstHit(this.market(row), side, autoCashout) : Infinity;
            const id = this.sql("INSERT INTO bets(round_id,player,terms,rounding,hit_time,state) VALUES(?,?,?,?,?,'open')")
                .run(row.id, player, JSON.stringify({ side, amount, autoEnabled, autoCashout }), this.rand(), Number.isFinite(hit) ? hit : null).lastInsertRowid;
            this.move(player, row.id, id, "stake", -Math.round(amount * 100), now);
        }
        else if (c.type === "leak") {
            const tier = LEAK_TIERS.find(t => t.id === c.tier);
            if (!tier)
                reject(400, "Invalid tier");
            if (this.leak(player, row.id))
                reject(409, "Signal already purchased");
            if (!this.sql("SELECT 1 FROM signals WHERE round_id=? AND tier=?").get(row.id, tier.id)) {
                const { side, scenario, accuracy } = generateLeak(this.rand, tier, this.market(row));
                this.sql("INSERT INTO signals VALUES(?,?,?)").run(row.id, tier.id, JSON.stringify({ tier, side, scenario, accuracy }));
            }
            this.sql("INSERT INTO purchases VALUES(?,?,?)").run(row.id, player, tier.id);
            this.move(player, row.id, null, "leak_fee", -100 * tier.usd, now);
        }
        else
            reject(400, "Unknown action");
    }
    view(token, cmd = null, known = 0) {
        if (!token)
            reject(401, "Open a fresh operator launch link");
        const response = this.atomic(() => {
            const now = this.now();
            const s = this.sql("SELECT player FROM sessions WHERE digest=? AND expires>?").get(digest(token), now);
            if (!s)
                reject(401, "Session expired. Open a fresh operator launch link");
            const row = this.advance(now);
            if (cmd !== null) {
                if (typeof cmd.id !== "string" || !/^[a-zA-Z0-9-]{1,64}$/.test(cmd.id))
                    reject(400, "Invalid command ID");
                const request = JSON.stringify([cmd.roundId, cmd.type, cmd.side, cmd.amount, cmd.autoEnabled, cmd.autoCashout, cmd.tier]);
                const prior = this.sql("SELECT request,status FROM commands WHERE player=? AND id=?").get(s.player, cmd.id);
                if (prior && prior.request !== request)
                    reject(409, "Command ID reused with different terms");
                if (!prior) {
                    this.db.exec("SAVEPOINT action");
                    let error;
                    try {
                        this.act(s.player, row, cmd, now);
                    }
                    catch (e) {
                        if (!(e instanceof ApiError))
                            throw e;
                        this.db.exec("ROLLBACK TO action");
                        error = e;
                    }
                    this.db.exec("RELEASE action");
                    this.sql("INSERT INTO commands VALUES(?,?,?,?)").run(s.player, cmd.id, request, error?.status ?? 200);
                    if (error)
                        return error;
                }
                else if (prior.status !== 200)
                    return new ApiError(prior.status, "Previously declined command");
            }
            const market = this.market(row), b = this.ticket(s.player, row.id);
            const phase = now < row.start ? "betting" : row.history ? "crashed" : "running";
            const elapsed = Math.max(0, Math.min(now - row.start, market.durationMs));
            const latest = this.sql("SELECT max(id) AS id FROM rounds WHERE history IS NOT NULL").get().id ?? 0;
            const ledger = this.sql(`SELECT m.round_id AS id,json_extract(r.history,'$.side') AS side,json_extract(r.history,'$.multiplier') AS multiplier,
                sum(CASE WHEN m.kind IN ('stake','refund') THEN -m.delta ELSE 0 END) AS staked,
                sum(CASE WHEN m.kind='payout' THEN m.delta ELSE 0 END) AS returned,
                sum(CASE WHEN m.kind='leak_fee' THEN -m.delta ELSE 0 END) AS fee,sum(m.delta) AS net,
                json_extract(s.payload,'$.tier.name') AS tier FROM movements m JOIN rounds r ON r.id=m.round_id
                LEFT JOIN purchases p ON p.round_id=r.id AND p.player=m.player
                LEFT JOIN signals s ON s.round_id=r.id AND s.tier=p.tier
                WHERE m.player=? AND r.history IS NOT NULL GROUP BY m.round_id
                HAVING staked>0 OR fee>0 ORDER BY m.round_id DESC LIMIT 50`).all(s.player).map(x => {
                const { side, multiplier } = x;
                return { id: x.id, side, multiplier, staked: x.staked / 100, returned: x.returned / 100,
                    leakTier: x.tier, leakCost: x.fee / 100, net: x.net / 100 };
            });
            return { roundId: row.id, phase, elapsed, countdown: Math.max(0, row.start - now),
                value: (row.history ? market.finalQuote : quoteAt(market, elapsed)) / 100,
                balance: this.sql("SELECT cents FROM accounts WHERE player=?").get(s.player).cents / 100,
                ticket: b ? { ...JSON.parse(b.terms), placed: true, cashedAt: b.multiplier, won: b.paid === null ? null : b.paid / 100 } : null,
                leak: this.leak(s.player, row.id), ledger, seed: null, hash: null,
                history: latest === known ? undefined : this.sql("SELECT history FROM rounds WHERE history IS NOT NULL ORDER BY id DESC LIMIT 50").all().map(x => JSON.parse(x.history)) };
        });
        if (response instanceof ApiError)
            throw response;
        return response;
    }
    transactions(after, limit) {
        return this.sql("SELECT * FROM movements WHERE id>? ORDER BY id LIMIT ?").all(after, limit);
    }
    close() { this.db.close(); }
}
