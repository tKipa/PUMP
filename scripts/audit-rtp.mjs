import { drawMarket, firstHit, resolveCashout } from "../src/lib/directional-market.js";
import { LEAK_TIERS, generateLeak, settledPayout } from "../src/lib/pump-engine.js";
import { stream, auditKey } from "../server/entropy.mjs";
const rounds = Number(process.argv[2] ?? 10_000_000);
const seed = Number(process.argv[3] ?? 20261218);
if (!Number.isSafeInteger(rounds) || rounds <= 0) throw Error("Expected a positive round count");
const market = stream(auditKey("market-" + seed)), signals = stream(auditKey("leak-" + seed));
const targets = [1.1, 1.5, 2, 3, 5, 10, 500, 2000, 10000];
const hits = targets.map(() => [0, 0]);
const leakHits = [0, 0];
for (let i = 0; i < rounds; i++) {
    const round = drawMarket(market);
    targets.forEach((m, j) => {
        for (const [index, side] of ["pump", "dump"].entries()) {
            const ticket = { side, autoEnabled: true, autoCashout: m, hitTime: firstHit(round, side, m) };
            const fill = resolveCashout(round, ticket, round.durationMs + 1);
            if (fill !== null) {
                if (fill !== m) throw Error("Unexpected fill price");
                hits[j][index]++;
            }
        }
    });
    LEAK_TIERS.forEach((tier, j) => { leakHits[j] += Number(generateLeak(signals, tier, round).hits); });
}
console.log(JSON.stringify({ rounds, seed, stake: 25, targets: targets.map((target, j) => {
    const paidPerDollar = settledPayout(25, target, 0) / 25;
    return { target, hits: hits[j], rtp: hits[j].map(n => n / rounds * paidPerDollar),
        theory: 0.97 / target * paidPerDollar };
}), leakHits }, null, 2));
