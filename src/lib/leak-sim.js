import { LEAK_TIERS, cappedPayout, generateLeak, mulberry, roundOutcome, } from "@/lib/pump-engine";
/**
 * Fully deterministic test-mode simulation: the same seed + round count always
 * reproduces the same scenario selections, hinted sides and outcomes.
 *
 * Strategy simulated: bet `stake` on the hinted side and cash out at
 * `cashout`x when the round's final side matches the hint.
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
        // payoff: leak cost always paid, stake returned at `cashout`x only if the
        // hinted side actually won and the round reached that multiplier
        const won = hintedSide === outcome.side && outcome.multiplier >= cashout;
        const roundNet = -tier.gel - stake + (won ? cappedPayout(stake, cashout) : 0);
        net += roundNet;
        multSum += outcome.multiplier;
        if (outcome.side === "pump")
            pump++;
        const s = stats.get(tier.name) ??
            { tier: tier.name, rounds: 0, statedAccuracy: 0, observedAccuracy: 0, net: 0 };
        s.rounds++;
        s.statedAccuracy += accuracy;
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
