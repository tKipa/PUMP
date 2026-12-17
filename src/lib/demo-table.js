import { BETTING_MS, CRASHED_MS, emptyBet, isValidStake, MAX_MULTIPLIER, LEAK_TIERS,
    generateLeak, hashSeed, mulberry, settledPayout } from "./pump-engine.js";
import { drawMarket, firstHit, quoteAt, resolveCashout } from "./directional-market.js";

export function newPlayer() {
    return { cents: 250000, ticket: null, leak: null, ledger: [] };
}

function pay(round, player, elapsed, manual = false) {
    const bet = player.ticket;
    if (!bet || bet.cashedAt !== null) return;
    const mult = resolveCashout(round, bet, elapsed, manual);
    if (mult === null) return;
    bet.cashedAt = mult;
    bet.won = settledPayout(bet.amount, mult, bet.roundingDraw);
    player.cents += Math.round(bet.won * 100);
}

// The table owns one clock and one path for everyone. Only view() is serialized.
export class DemoTable {
    constructor(now, nextRound, rand) {
        this.nextRound = nextRound;
        this.rand = rand;
        this.players = new Set();
        this.history = [];
        this.id = 0;
        this.open(now);
    }
    open(now) {
        this.id++;
        const { round, seed = null } = this.nextRound();
        this.round = round;
        this.seed = seed;
        this.start = now + BETTING_MS;
        this.end = this.start + round.durationMs;
        this.closed = false;
        this.signals = new Map();
        this.players.clear();
    }
    advance(now) {
        if (now >= this.end && !this.closed) {
            this.closed = true;
            for (const p of this.players) {
                pay(this.round, p, this.round.durationMs);
                if (!p.ticket && !p.leak) continue;
                const staked = p.ticket?.amount ?? 0, returned = p.ticket?.won ?? 0;
                const leakCost = p.leak?.tier.usd ?? 0;
                p.ledger.unshift({ id: this.id, staked, returned, net: returned - staked - leakCost,
                    leakTier: p.leak?.tier.name ?? null, leakCost, side: this.round.side ?? "pivot",
                    multiplier: this.round.multiplier });
                p.ledger.length = Math.min(50, p.ledger.length);
            }
            const curve = Array.from({ length: 91 }, (_, i) => {
                const t = this.round.durationMs * i / 90;
                return { t, v: (i === 90 ? this.round.finalQuote : quoteAt(this.round, t)) / 100 };
            });
            // Keep both true extrema even when a sampled replay misses a short leg.
            for (const [side, peak] of [["pump", this.round.pumpPeak], ["dump", this.round.dumpPeak]]) {
                if (!peak) continue;
                const t = firstHit(this.round, side, peak / 100);
                curve.push({ t, v: (side === "pump" ? 1 : -1) * (peak - 100) / 100 });
            }
            curve.sort((a, b) => a.t - b.t);
            this.history.unshift({ id: this.id, side: this.round.side ?? "pivot",
                multiplier: this.round.multiplier, durationMs: this.round.durationMs, curve,
                endedAt: Date.now() - Math.max(0, now - this.end) });
            this.history.length = Math.min(50, this.history.length);
        }
        if (now >= this.end + CRASHED_MS) {
            for (const p of this.players) { p.ticket = null; p.leak = null; }
            this.open(now);
        }
    }
    act(p, cmd, now) {
        this.advance(now);
        if (cmd.roundId !== this.id) return;
        if (cmd.type === "cashout" && cmd.side === p.ticket?.side && now >= this.start)
            return pay(this.round, p, now - this.start, true);
        if (now >= this.start) return;
        if (cmd.type === "leak" && !p.leak) {
            const tier = LEAK_TIERS.find(t => t.id === cmd.tier);
            if (!tier || p.cents < tier.usd * 100) return;
            if (!this.signals.has(tier.id)) this.signals.set(tier.id, generateLeak(this.rand, tier, this.round));
            const { side, scenario, accuracy } = this.signals.get(tier.id);
            p.leak = { tier, side, scenario, accuracy };
            p.cents -= tier.usd * 100;
            this.players.add(p);
        }
        if (cmd.type === "cancel" && p.ticket && cmd.side === p.ticket.side) {
            p.cents += Math.round(p.ticket.amount * 100);
            p.ticket = null;
        }
        if (cmd.type !== "place" || p.ticket || !["pump", "dump"].includes(cmd.side) ||
            !isValidStake(cmd.amount) || p.cents < Math.round(cmd.amount * 100) ||
            typeof cmd.autoEnabled !== "boolean" || !Number.isFinite(cmd.autoCashout) ||
            cmd.autoCashout < 1.1 || cmd.autoCashout > MAX_MULTIPLIER ||
            Math.abs(cmd.autoCashout * 100 - Math.round(cmd.autoCashout * 100)) > 1e-7) return;
        const { side, amount, autoCashout, autoEnabled } = cmd;
        p.ticket = { ...emptyBet(amount, autoCashout), placed: true, side, autoEnabled,
            hitTime: autoEnabled ? firstHit(this.round, side, autoCashout) : Infinity,
            roundingDraw: this.rand() };
        p.cents -= Math.round(amount * 100);
        this.players.add(p);
    }
    view(p, now, knownHistoryId) {
        this.advance(now);
        const phase = now < this.start ? "betting" : this.closed ? "crashed" : "running";
        if (phase === "running") pay(this.round, p, now - this.start);
        const elapsed = Math.min(this.round.durationMs, Math.max(0, now - this.start));
        const quote = this.closed ? this.round.finalQuote : quoteAt(this.round, elapsed);
        const b = p.ticket;
        const ticket = b ? { side: b.side, amount: b.amount, autoEnabled: b.autoEnabled,
            autoCashout: b.autoCashout, placed: true, won: b.won, cashedAt: b.cashedAt } : null;
        return { roundId: this.id, phase, elapsed, value: quote / 100,
            countdown: Math.max(0, this.start - now), balance: p.cents / 100,
            ticket, leak: p.leak, ledger: p.ledger, history: knownHistoryId === (this.history[0]?.id ?? 0)
                ? undefined : this.history,
            seed: this.seed, hash: this.seed === null ? null : hashSeed(this.seed) };
    }
}

export function localDemo(now) {
    let fixed = null, seeds = Math.random, signals = Math.random;
    const table = new DemoTable(now, () => {
        const seed = Math.floor(seeds() * 2 ** 32);
        signals = fixed === null ? Math.random : mulberry(seed ^ 0x13572468);
        return { seed, round: drawMarket(mulberry(seed)) };
    }, () => signals());
    return { table, lock(seed, time) {
        if (time >= table.start || table.players.size) return false;
        fixed = seed;
        seeds = seed === null ? Math.random : mulberry(seed);
        table.open(time);
        return true;
    } };
}
