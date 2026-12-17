import { LEAK_TIERS, settledPayout, generateLeak, mulberry, roundOutcome, } from "./pump-engine.js";
/**
 * Fully deterministic test-mode simulation: the same seed + round count always
 * reproduces the same scenario selections, hinted sides and outcomes.
 *
 * Strategy simulated: bet `stake` on the hinted side and cash out at
 * `cashout`x on the first touch by the hinted side.
 */
export function simulateRounds(seed, rounds, opts = {}) {
    const stake = opts.stake ?? 25;
    const cashout = opts.cashout ?? 2;
    const rand = mulberry(seed);
    const stats = new Map();
    const sample = [];
    let pump = 0;
    let multSum = 0;
    let net = 0;
    for (let i = 0; i < rounds; i++) {
        const roundSeed = Math.floor(rand() * 1e9);
        const outcome = roundOutcome(roundSeed);
        const tier = opts.tier ?? LEAK_TIERS[Math.floor(rand() * LEAK_TIERS.length)];
        const leak = generateLeak(rand, tier, outcome);
        const accuracy = leak.accuracy;
        const scenario = leak.scenario;
        const correct = leak.hits;
        const hintedSide = leak.side;
        // The fee is paid even if the named side misses the selected target.
        const won = (hintedSide === "pump" ? outcome.pumpPeak : outcome.dumpPeak) >= Math.round(100 * cashout);
        const roundNet = -tier.usd - stake + (won ? settledPayout(stake, cashout, rand()) : 0);
        net += roundNet;
        multSum += outcome.multiplier;
        if (outcome.side === "pump")
            pump++;
        const s = stats.get(tier.name) ??
            { tier: tier.name, rounds: 0, statedAccuracy: 0, observedAccuracy: 0, net: 0 };
        s.rounds++;
        s.statedAccuracy += 100 * tier.probability;
        s.observedAccuracy += correct ? 1 : 0;
        s.net += roundNet;
        stats.set(tier.name, s);
        if (sample.length < 8) {
            sample.push({
                index: i + 1,
                seed: roundSeed,
                tier: tier.name,
                accuracy,
                scenario: scenario.name,
                hintedSide,
                outcomeSide: outcome.side,
                outcomeMultiplier: outcome.multiplier,
                hintCorrect: correct,
                net: roundNet,
            });
        }
    }
    return {
        seed,
        rounds,
        pumpShare: rounds ? (100 * pump) / rounds : 0,
        avgMultiplier: rounds ? multSum / rounds : 0,
        net,
        tiers: [...stats.values()]
            .map((s) => ({
            ...s,
            statedAccuracy: s.statedAccuracy / s.rounds,
            observedAccuracy: (100 * s.observedAccuracy) / s.rounds,
        }))
            .sort((a, b) => a.tier.localeCompare(b.tier)),
        sample,
    };
}
