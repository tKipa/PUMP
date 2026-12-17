export const BETTING_MS = 6000;
export const CRASHED_MS = 3000;
export const emptyBet = (amount = 25, autoCashout = 5) => ({
    amount,
    autoCashout,
    autoEnabled: false,
    placed: false,
    cashedAt: null,
    won: null,
});
/** Fixed house edge honoured by the round generator. */
export const HOUSE_EDGE = 0.03;
/** Hard cap so the tail stays renderable. */
export const MAX_MULTIPLIER = 10_000;
export const MIN_STAKE_USD = 0.10;
export const MAX_STAKE_USD = 100;
export const roundUsd = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
export const isValidStake = (value) => Number.isFinite(value) &&
    value >= MIN_STAKE_USD && value <= MAX_STAKE_USD &&
    Math.abs(value - roundUsd(value)) < 1e-9;
/**
 * Round outcome drawn straight from the seed so that
 *   P(peak multiplier >= m) = (1 - HOUSE_EDGE) / m
 * which is exactly a 3% edge for any cashout target m, and
 *   P(side = S and multiplier >= m) = 0.5 * (1 - HOUSE_EDGE) / m.
 * The crash time is then solved against `marketValue` so the drawn side and
 * multiplier are what the player actually sees on the chart.
 */
export function rollRound(seed) {
    const r = mulberry(seed);
    const u = r();
    const side = r() > 0.5 ? "pump" : "dump";
    const target = u >= 1 - HOUSE_EDGE ? 1 : Math.min(MAX_MULTIPLIER, (1 - HOUSE_EDGE) / u);
    const want = target - 1;
    if (want <= 0) {
        // instant liquidation (probability = HOUSE_EDGE): crash while the market is
        // still flat, so nothing above 1.00x is ever reached
        let t = 900 + u * 300;
        for (let s = 400; s <= 1400; s += 4) {
            if (Math.abs(marketValue(s, seed)) < 0.03) {
                t = s;
                break;
            }
        }
        return { side: sideOf(marketValue(t, seed)), multiplier: 1, durationMs: t };
    }
    let bestT = 1500;
    let bestAbs = -1;
    for (let t = 250; t <= 90000; t += 4) {
        const v = marketValue(t, seed);
        if (sideOf(v) !== side)
            continue;
        const abs = Math.abs(v);
        if (abs >= want) {
            // clamp the graded multiplier to the drawn target so the tail keeps the
            // exact 0.97/m distribution despite the discrete time scan
            return { side, multiplier: Math.min(multiplierFrom(v), target), durationMs: t };
        }
        if (abs > bestAbs) {
            bestAbs = abs;
            bestT = t;
        }
    }
    const v = marketValue(bestT, seed);
    return { side: sideOf(v), multiplier: multiplierFrom(v), durationMs: bestT };
}
/** Crash time of a round, consistent with `rollRound`. */
export function rollCrashDuration(seed) {
    return rollRound(seed).durationMs;
}
export function mulberry(a) {
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
export function hashSeed(seed) {
    const r = mulberry(seed ^ 0x9e3779b9);
    let out = "";
    for (let i = 0; i < 16; i++)
        out += Math.floor(r() * 16).toString(16);
    return out;
}
/** Oscillating market value around the pivot (0). Grows in amplitude over time. */
export function marketValue(elapsedMs, seed) {
    const r = mulberry(seed);
    const p1 = r() * Math.PI * 2;
    const p2 = r() * Math.PI * 2;
    const p3 = r() * Math.PI * 2;
    const bias = (r() - 0.5) * 0.6;
    const t = elapsedMs / 1000;
    const amp = Math.pow(1 + t * 0.55, 1.35) - 1;
    const wave = Math.sin(t * 1.35 + p1) * 0.62 +
        Math.sin(t * 2.7 + p2) * 0.26 +
        Math.sin(t * 5.1 + p3) * 0.12 +
        bias * Math.sin(t * 0.45);
    // Preserve the original first 45 seconds. Rare, long rounds need a
    // growing tail to make the configured 10,000x ceiling reachable.
    const tail = Math.pow(2, Math.max(0, t - 45) / 3);
    const value = wave * amp * tail;
    return Math.max(1 - MAX_MULTIPLIER, Math.min(MAX_MULTIPLIER - 1, value));
}
export const multiplierFrom = (v) => Math.min(MAX_MULTIPLIER, 1 + Math.abs(v));
export const sideOf = (v) => (v >= 0 ? "pump" : "dump");
/**
 * Deterministic outcome of a round, derived from its seed only.
 * Lets a leak bought pre-round be graded against the real result.
 */
export function roundOutcome(seed) {
    return rollRound(seed);
}
export const MAX_PAYOUT_USD = 50_000;
/** Maximum gross return per individual bet, including the stake. */
export function cappedPayout(stake, multiplier) {
    if (!Number.isFinite(stake) || !Number.isFinite(multiplier) || stake <= 0 || multiplier < 0)
        return 0;
    return roundUsd(Math.min(MAX_PAYOUT_USD, stake * Math.min(MAX_MULTIPLIER, multiplier)));
}
export const LEAK_TIERS = [
    { id: 1, name: "WHISPER", usd: 5, threshold: 1.5, probability: 0.4 },
    { id: 2, name: "DESK TIP", usd: 10, threshold: 2.0, probability: 0.3 },
];
/**
 * Chance the leak names the winning side. Chosen so the claim
 * "side S moves beyond `threshold`x" is true exactly `probability` of the time
 * given the 3%-edge round distribution:
 *   probability = accuracy * (1 - HOUSE_EDGE) / threshold
 */
export const leakDirectionAccuracy = (t) => Math.min(1, (t.probability * t.threshold) / (1 - HOUSE_EDGE));
/**
 * Generate a leak for a round whose outcome is already committed.
 * Deterministic when `rand` is seeded.
 */
export function generateLeak(rand, tier, outcome) {
    const rightSide = rand() < leakDirectionAccuracy(tier);
    const side = rightSide ? outcome.side : outcome.side === "pump" ? "dump" : "pump";
    const pool = HINTS.filter((h) => h.side === side);
    const scenario = pool[Math.floor(rand() * pool.length)];
    return {
        tier,
        side,
        threshold: tier.threshold,
        accuracy: Math.round(tier.probability * 100),
        scenario,
        hits: side === outcome.side && outcome.multiplier >= tier.threshold,
    };
}
export const BOT_NAMES = [
    "whale_kirk",
    "satoshi_jr",
    "degen_maka",
    "LiquidatedLuka",
    "MoonGio",
    "BearHunter",
    "nino.eth",
    "PaperHands",
    "TendieKing",
    "ShortSeller",
    "GigaChad_99",
    "RektRabbit",
    "AlphaLeak",
    "CandleWick",
    "ApeInDato",
];
export const HINTS = [
    { name: "WAREHOUSE FLOOD", text: "Company warehouses flooded — inventory wiped out", side: "dump" },
    { name: "INSURANCE PAYOUT", text: "Flooded warehouse insured for triple its value", side: "pump" },
    { name: "RATE CUT", text: "Central bank hints at a surprise rate cut", side: "pump" },
    { name: "WHALE AWAKE", text: "Whale wallet just woke up after 6 years", side: "dump" },
    { name: "PROBE OPENED", text: "Regulator opens a surprise investigation", side: "dump" },
    { name: "ETF RUMOUR", text: "ETF approval rumours spreading fast", side: "pump" },
    { name: "WITHDRAWALS HALTED", text: "Exchange halts withdrawals for 'maintenance'", side: "dump" },
    { name: "DESK BUYING", text: "Insider buying detected on three desks", side: "pump" },
    { name: "LEVERAGE PEAK", text: "Leverage ratio hits an all-time high", side: "dump" },
    { name: "FACTORY FIRE", text: "Factory fire in Shenzhen halts the supply chain", side: "dump" },
    { name: "CFO EXIT", text: "CFO resigns hours before the earnings call", side: "dump" },
    { name: "PENSION INFLOW", text: "Pension fund quietly building a huge position", side: "pump" },
    { name: "MERGER LEAK", text: "Surprise merger leak from a law firm intern", side: "pump" },
    { name: "PORT STRIKE", text: "Port strike freezes container shipments", side: "dump" },
    { name: "GRID FAILURE", text: "Mining rigs go offline after a grid failure", side: "dump" },
    { name: "SOVEREIGN BUY", text: "Sovereign fund adds crypto to its reserves", side: "pump" },
    { name: "AUDIT REFUSED", text: "Auditor refuses to sign the annual report", side: "dump" },
    { name: "PRE-ORDER LEAK", text: "Record pre-orders leak from a supplier", side: "pump" },
    { name: "TANKER AGROUND", text: "Tanker runs aground, freight rates spike", side: "dump" },
    { name: "SHORT SQUEEZE", text: "Short squeeze building in the options book", side: "pump" },
];
export const randomHint = () => HINTS[Math.floor(Math.random() * HINTS.length)];
/** Deterministic variant of `hintForAccuracy`, driven by an injected RNG. */
export const hintForAccuracySeeded = (rand, accuracy, truth) => {
    const correct = rand() * 100 < accuracy;
    const wanted = correct ? truth : truth === "pump" ? "dump" : "pump";
    const pool = HINTS.filter((h) => h.side === wanted);
    return { scenario: pool[Math.floor(rand() * pool.length)], correct };
};
/**
 * Pick a leak scenario whose suggested side is correct with probability
 * `accuracy` (%). Higher tiers therefore point the right way more often.
 */
export const hintForAccuracy = (accuracy, truth) => {
    const actual = truth ?? (Math.random() > 0.5 ? "pump" : "dump");
    const correct = Math.random() * 100 < accuracy;
    const wanted = correct ? actual : actual === "pump" ? "dump" : "pump";
    const pool = HINTS.filter((h) => h.side === wanted);
    return pool[Math.floor(Math.random() * pool.length)];
};
export const CHAT_SEED = [
    { user: "MoonGio", text: "10x or nothing 🚀" },
    { user: "BearHunter", text: "dump is free money today" },
    { user: "nino.eth", text: "who hedged both sides?" },
    { user: "PaperHands", text: "cashed at 1.2x, no regrets" },
    { user: "whale_kirk", text: "that leak was actually right lol" },
];
export const CHAT_LINES = [
    "PUMP IT 🚀",
    "rekt again 💀",
    "hold hold hold",
    "auto cashout saved me",
    "the surfer is winning",
    "broker arm is shaking",
    "1000x incoming trust",
    "i'm all in on dump",
    "why did i cash out early",
    "insider leak was 55% lmao",
    "green candle magic ✨",
    "liquidation speedrun",
];
