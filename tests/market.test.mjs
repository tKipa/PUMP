import test from "node:test";
import assert from "node:assert/strict";
import { drawMarket, firstHit, quoteAt, resolveCashout } from "../src/lib/directional-market.js";
import { generateLeak, LEAK_TIERS, mulberry, settledPayout } from "../src/lib/pump-engine.js";
import { DemoTable, newPlayer } from "../src/lib/demo-table.js";
import { simulateRounds } from "../src/lib/leak-sim.js";

function sequence(...values) {
    let i = 0;
    return () => { assert.ok(i < values.length, "scripted draw exhausted"); return values[i++]; };
}
// A 10,000x Pump excursion, reset, a 10,000x Dump excursion and a Dump burn.
function bothCaps() {
    return drawMarket(sequence(0, 0, 0, 0, 0, 0, 0.9, 0, 0.5));
}
const place = (id, side, amount = 25, target = 2, enabled = true) => ({
    type: "place", roundId: id, side, amount, autoEnabled: enabled, autoCashout: target,
});

test("opening burn never offers either side a quote", () => {
    const round = drawMarket(sequence(0.99));
    for (const side of ["pump", "dump"]) {
        assert.equal(firstHit(round, side, 1.1), Infinity);
        assert.equal(resolveCashout(round, { side }, 0, true), null);
    }
});

test("every cent is offered on each side, including the cap before burn", () => {
    const r = bothCaps();
    for (const side of ["pump", "dump"]) {
        for (const cents of [101, 110, 143, 150, 200, 33333, 999999, 1000000]) {
            const hit = firstHit(r, side, cents / 100);
            assert.ok(hit < r.durationMs);
            assert.equal(Math.abs(quoteAt(r, hit)), cents - 100);
            assert.ok(Math.abs(quoteAt(r, hit - 1e-7)) < cents - 100);
        }
    }
    const bet = { side: "dump", autoEnabled: true, autoCashout: 2, hitTime: firstHit(r, "dump", 2) };
    assert.equal(resolveCashout(r, bet, r.durationMs + 9999), 2);
    assert.equal(resolveCashout(r, { side: "dump" }, r.durationMs, true), null);
    assert.equal(resolveCashout(r, { side: "pump" }, bet.hitTime, true), null);
});

test("same market path pays early Pump even when it burns on Dump", () => {
    const r = bothCaps();
    const table = new DemoTable(0, () => ({ round: r }), () => 0.71);
    const a = newPlayer(), b = newPlayer();
    table.act(a, place(table.id, "pump"), 10);
    table.act(b, place(table.id, "dump", 100, 10000), 20);
    table.act(a, place(table.id, "dump"), 21);
    assert.equal(a.ticket.side, "pump");
    table.view(a, table.start + firstHit(r, "pump", 3));
    assert.equal(a.ticket.cashedAt, 2);
    table.act(a, { type: "cashout", side: "pump", roundId: table.id }, table.start + 2000);
    assert.equal(a.cents, 252500);
    table.advance(table.end + 4000);
    assert.equal(b.cents, (2500 - 100 + 50000) * 100);
    assert.equal(b.ledger[0].returned, 50000);
    assert.equal(a.ledger[0].net, 25);
    assert.equal(a.ticket, null);
    table.act(a, place(table.id - 1, "pump"), table.start - 50);
    assert.equal(a.ticket, null);
});

test("purchases, cancellation, input validation and post-close grading", () => {
    const r = bothCaps(), table = new DemoTable(100, () => ({ round: r }), mulberry(2));
    const a = newPlayer(), b = newPlayer();
    for (const bad of [place(1,"invalid"),place(1,"pump",101),place(1,"dump",1,1.111)]) table.act(a, bad, 200);
    assert.equal(a.ticket, null);
    table.act(a, place(1,"pump"), 200);
    table.act(a, { type: "cancel", side: "pump", roundId: 1 }, 201);
    table.act(a, { type: "cancel", side: "pump", roundId: 1 }, 201);
    assert.equal(a.cents,250000);
    const buy = { type: "leak", tier: 1, roundId: 1 };
    table.act(a,buy,202); table.act(a,buy,203); table.act(b,buy,204);
    assert.equal(a.cents,249500);
    assert.deepEqual(a.leak,b.leak);
    table.act(a,place(1,"dump",25,2,false),205);
    table.act(a,{ type:"cashout", roundId:1, side:"dump" }, table.start + firstHit(r,"dump",3) + 0.01);
    assert.equal(a.ticket.cashedAt,3);
    table.act(b,place(1,"pump"),table.end);
    assert.equal(b.ticket,null);
    const view = table.view(a,table.end);
    assert.ok(!("roundingDraw" in view.ticket) && !("hitTime" in view.ticket) && !("hits" in view.leak));
});

test("fractional-cent payoff, per-stake cap and both leak outcomes", () => {
    assert.equal(settledPayout(0.1, 1.15, 0.49), 0.12);
    assert.equal(settledPayout(0.1, 1.15, 0.51), 0.11);
    assert.equal(settledPayout(25, 10000, 0), 50000);
    assert.equal(settledPayout(5, 10000, 0), 50000);
    assert.equal(settledPayout(0.1, 10000, 0), 1000);
    assert.ok(generateLeak(sequence(0,0),LEAK_TIERS[0],bothCaps()).hits);
    assert.equal(generateLeak(sequence(0,0),LEAK_TIERS[0],drawMarket(sequence(0.99))).hits,false);
});

test("30,000 seeded full paths agree with summary mode, clock and directional first-hit settlement", () => {
    for (let seed = 0; seed < 30000; seed++) {
        const round = drawMarket(mulberry(seed));
        const summary = drawMarket(mulberry(seed), false);
        assert.equal(round.finalQuote,summary.finalQuote);
        for (const [side,sign] of [["pump",1],["dump",-1]]) {
            const target = [1.1,1.5,2,3,5,10,2000,10000][seed % 8];
            const expected = round.legs.some(l => l.sign === sign && l.peak >= Math.round(target * 100));
            const hit = firstHit(round,side,target);
            assert.equal(Number.isFinite(hit),expected);
            assert.equal(summary[side + "Peak"] >= Math.round(target * 100),expected);
            if (expected) assert.equal(quoteAt(round,hit),sign * (Math.round(target*100)-100));
            const ticket = {side,autoEnabled:true,autoCashout:target,hitTime:hit};
            assert.equal(resolveCashout(round,ticket,round.durationMs + 1000),expected ? target : null);
        }
    }
    assert.deepEqual(simulateRounds(312,100),simulateRounds(312,100));
});
