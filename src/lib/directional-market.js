// Prices are signed integer distances from the pivot, in hundredths of a multiplier.
// A leg quotes every outward cent in order and ends with a jump to the pivot or a burn.
export const TARGET_RTP = 0.97;
export const MAX_MULTIPLIER = 10_000;
const CAP = 100 * MAX_MULTIPLIER;
const ENTRY = 1.01;
const LAUNCH = 2 * ENTRY / (1 + ENTRY * ENTRY);
const ENTRY_SCALE = ENTRY - 1 / ENTRY;
const PIVOT_MS = 6;
const PRICE_CLOCK_MS = 440;

// Time to first quote an integer price within a leg. Its speed contains no
// information about where the leg will stop.
function quoteTime(start, cents) {
    return start + PRICE_CLOCK_MS * Math.log(cents / 101);
}

export function drawMarket(rand, recordPath = true) {
    const legs = recordPath ? [] : null;
    let pumpPeak = 0;
    let dumpPeak = 0;
    let time = 0;
    let finalQuote = 0;
    // The opening loss happens before either side can cash out.
    if (rand() < TARGET_RTP) {
        while (rand() < LAUNCH) {
            const sign = rand() < 0.5 ? 1 : -1;
            const u = rand();
            const scale = ENTRY_SCALE / u;
            const peak = u === 0 ? CAP : Math.max(101, Math.min(CAP,
                Math.floor(50 * (scale + Math.sqrt(scale * scale + 4)))));
            if (sign > 0) pumpPeak = Math.max(pumpPeak, peak);
            else dumpPeak = Math.max(dumpPeak, peak);
            if (legs) {
                const start = time + PIVOT_MS;
                time = quoteTime(start, peak + 1);
                legs.push({ start, end: time, sign, peak });
            }
            const m = peak / 100;
            const next = (peak + 1) / 100;
            const returnToPivot = peak === CAP ? 1 / m : (m + next) / (1 + m * next);
            if (rand() >= returnToPivot) {
                finalQuote = sign * (peak - 100);
                break;
            }
        }
    }
    const durationMs = legs ? (finalQuote === 0 ? time + PIVOT_MS : time) : null;
    return { legs, pumpPeak, dumpPeak, durationMs, finalQuote,
        side: finalQuote === 0 ? null : finalQuote > 0 ? "pump" : "dump",
        multiplier: 1 + Math.abs(finalQuote) / 100 };
}

export function quoteAt(round, elapsed) {
    if (!(elapsed >= 0) || elapsed >= round.durationMs) return 0;
    let lo = 0;
    let hi = round.legs.length;
    while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (round.legs[mid].end <= elapsed) lo = mid + 1;
        else hi = mid;
    }
    const leg = round.legs[lo];
    if (!leg || elapsed < leg.start) return 0;
    let cents = Math.min(leg.peak, Math.floor(101 * Math.exp((elapsed - leg.start) / PRICE_CLOCK_MS)));
    // Invert using the same clock at exact floating-point boundaries.
    if (cents < leg.peak && quoteTime(leg.start, cents + 1) <= elapsed) cents++;
    if (cents > 101 && quoteTime(leg.start, cents) > elapsed) cents--;
    return leg.sign * (Math.max(101, cents) - 100);
}

export function firstHit(round, side, target) {
    if ((side !== "pump" && side !== "dump") || !Number.isFinite(target) ||
        target < 1.01 || target > MAX_MULTIPLIER) return Infinity;
    const cents = Math.round(target * 100);
    if (Math.abs(cents - target * 100) > 1e-7) return Infinity;
    if ((side === "pump" ? round.pumpPeak : round.dumpPeak) < cents) return Infinity;
    const sign = side === "pump" ? 1 : -1;
    const leg = round.legs.find(leg => leg.sign === sign && leg.peak >= cents);
    return quoteTime(leg.start, cents);
}

// Auto wins a tie with manual. A delayed observer still receives an earlier fill.
export function resolveCashout(round, ticket, elapsed, manual = false) {
    if (ticket.autoEnabled && Number.isFinite(ticket.hitTime) && elapsed >= ticket.hitTime)
        return ticket.autoCashout;
    if (!manual) return null;
    const quote = quoteAt(round, elapsed);
    if (!quote || (quote > 0 ? "pump" : "dump") !== ticket.side) return null;
    return (100 + Math.abs(quote)) / 100;
}

export function roundSummary(market, id, endedAt) {
    const curve = Array.from({ length: 91 }, (_, i) => {
        const t = market.durationMs * i / 90;
        return { t, v: (i === 90 ? market.finalQuote : quoteAt(market, t)) / 100 };
    });
    for (const [side, sign, peak] of [["pump", 1, market.pumpPeak], ["dump", -1, market.dumpPeak]]) {
        if (peak) curve.push({ t: firstHit(market, side, peak / 100), v: sign * (peak - 100) / 100 });
    }
    return { id, side: market.side ?? "pivot", multiplier: market.multiplier,
        durationMs: market.durationMs, endedAt, curve: curve.sort((a, b) => a.t - b.t) };
}
