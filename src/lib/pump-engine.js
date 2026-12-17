import { drawMarket, quoteAt, MAX_MULTIPLIER, TARGET_RTP } from "./directional-market.js";
export { MAX_MULTIPLIER };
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
export const HOUSE_EDGE = Math.round(100 * (1 - TARGET_RTP)) / 100;
export const MIN_STAKE_USD = 0.10;
export const MAX_STAKE_USD = 100;
export const roundUsd = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
export const isValidStake = (value) => Number.isFinite(value) &&
    value >= MIN_STAKE_USD && value <= MAX_STAKE_USD &&
    Math.abs(value - roundUsd(value)) < 1e-9;
export function rollRound(seed) {
    return drawMarket(mulberry(seed));
}
// Legacy replay helpers keep the original seed/time API.
let replaySeed, replayRound;
export function marketValue(elapsed, seed) {
    if (!replayRound || seed !== replaySeed) {
        replaySeed = seed;
        replayRound = rollRound(seed);
    }
    return (elapsed >= replayRound.durationMs ? replayRound.finalQuote : quoteAt(replayRound, elapsed)) / 100;
}
export const rollCrashDuration = seed => rollRound(seed).durationMs;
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
export const multiplierFrom = (v) => Math.min(MAX_MULTIPLIER, 1 + Math.abs(v));
export const sideOf = (v) => (v > 0 ? "pump" : v < 0 ? "dump" : null);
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
// The signal is slightly biased only when exactly one side reaches the tier.
function leakTier(id, name, usd, threshold, bias) {
    const m = threshold;
    const exactlyOne = TARGET_RTP * (2 * m / (1 + m * m)) * (1 - 1 / (m * m));
    return { id, name, usd, threshold, bias, probability: TARGET_RTP / m + bias * exactlyOne };
}
export const LEAK_TIERS = [
    leakTier(1, "WHISPER", 5, 1.5, 0.005),
    leakTier(2, "DESK TIP", 10, 2, 0.01),
];
export function generateLeak(rand, tier, outcome) {
    const pump = outcome.pumpPeak >= Math.round(tier.threshold * 100);
    const dump = outcome.dumpPeak >= Math.round(tier.threshold * 100);
    const side = rand() < 0.5 + tier.bias * (Number(pump) - Number(dump)) ? "pump" : "dump";
    const pool = HINTS.filter(h => h.side === side);
    return { tier, side, threshold: tier.threshold, accuracy: Math.round(100 * tier.probability),
        scenario: pool[Math.floor(rand() * pool.length)], hits: side === "pump" ? pump : dump };
}

// An independent, hidden uniform draw settles fractional cents without a rounding edge.
export function settledPayout(stake, multiplier, roundingDraw) {
    const product = Math.round(stake * 100) * Math.round(multiplier * 100);
    const cents = Math.floor(product / 100) + Number(roundingDraw * 100 < product % 100);
    return Math.min(MAX_PAYOUT_USD, cents / 100);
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
