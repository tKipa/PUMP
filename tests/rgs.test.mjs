import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drawMarket, firstHit } from "../src/lib/directional-market.js";
import { RgsStore } from "../server/rgs/store.mjs";
function market() {
    const words = [0, 0, 0, 0, 0, 0, 0.9, 0, 0.5];
    return drawMarket(() => words.shift());
}
function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), "pump-rgs-")), path = join(dir, "pump.sqlite");
    let time = 100000, store;
    const open = () => new RgsStore(path, { clock: () => time, nextMarket: market, rand: () => 0.1 });
    store = open();
    t.after(() => { store.close(); rmSync(dir, { recursive: true, force: true }); });
    return { get r() { return store; }, at(n) { time = n; }, restart() { store.close(); store = open(); }, second: open };
}
const bet = (id, side, amount = 25, autoCashout = 2, autoEnabled = true) => ({
    id, type: "place", roundId: 1, side, amount, autoCashout, autoEnabled,
});
test("one shared round pays opposing first touches and reconciles across two restarts", t => {
    const f = fixture(t), a = f.r.exchange(f.r.issue("a")), b = f.r.exchange(f.r.issue("b"));
    const up = bet("p", "pump"), down = bet("d", "dump", 100, 10000);
    assert.equal(f.r.view(a, up).balance, 2475);
    assert.equal(f.r.view(b, down).balance, 2400);
    f.restart();
    assert.equal(f.r.view(a, up).balance, 2475);
    f.at(106000 + firstHit(market(), "pump", 3));
    assert.equal(f.r.view(a).ticket.cashedAt, 2);
    assert.equal(f.r.view(b).ticket.cashedAt, null);
    const before = f.r.transactions(0, 100).at(-1).id;
    // Nobody polls B between its touch and a process restart after the burn.
    f.at(106000 + market().durationMs + 5000);
    f.restart();
    const state = f.r.view(b, down);
    assert.equal(state.balance, 52400);
    assert.equal(state.roundId, 2);
    assert.equal(state.ledger[0].returned, 50000);
    assert.equal(state.history[0].side, "dump");
    assert.equal(f.r.view(a).balance, 2525);
    assert.deepEqual(f.r.transactions(before, 100).map(m => [m.kind, m.delta]), [["payout", 5000000]]);
    assert.equal(f.r.transactions(0, 100).filter(m => m.kind === "payout").length, 2);
    for (const [player, cents] of [["a", 252500], ["b", 5240000]]) {
        const rows = f.r.transactions(0, 100).filter(m => m.player === player);
        assert.equal(rows.reduce((sum, m) => sum + m.delta, 0), cents);
        assert.equal(rows.at(-1).balance_after, cents);
    }
});
test("sessions share the same player and durable idempotency across database handles", t => {
    const f = fixture(t), token = f.r.issue("same"), a = f.r.exchange(token);
    assert.throws(() => f.r.exchange(token), /used/);
    const r2 = f.second();
    try {
        const b = r2.exchange(r2.issue("same"));
        const up = bet("one", "pump");
        f.r.view(a, up);
        assert.equal(r2.view(b, up).balance, 2475);
        assert.throws(() => r2.view(b, bet("one", "dump")), /reused/);
        assert.throws(() => r2.view(b, bet("two", "dump")), /One side/);
        r2.view(b, { id: "cancel", roundId: 1, type: "cancel", side: "pump" });
        assert.equal(f.r.view(a, up).balance, 2500);
        assert.throws(() => f.r.view(a, bet("two", "dump")), /declined/);
        assert.equal(f.r.view(a, bet("three", "dump", 25, 2, false)).ticket.side, "dump");
        f.at(106000 + firstHit(market(), "pump", 3));
        assert.throws(() => f.r.view(a, { type: "cashout", side: "dump", roundId: 1, id: "wrong-time" }), /inactive/);
        f.at(106000 + firstHit(market(), "dump", 3) + 0.001);
        const cash = { type: "cashout", side: "dump", roundId: 1, id: "manual" };
        assert.equal(f.r.view(a, cash).ticket.cashedAt, 3);
        assert.equal(r2.view(b, cash).balance, 2550);
    }
    finally {
        r2.close();
    }
});
test("paid signals survive recovery, losing bets settle and future outcomes stay private", t => {
    const f = fixture(t), a = f.r.exchange(f.r.issue("a")), b = f.r.exchange(f.r.issue("b"));
    const buy = { id: "leak", type: "leak", roundId: 1, tier: 1 };
    const leak = f.r.view(a, buy).leak;
    assert.equal(f.r.view(a, buy).balance, 2495);
    assert.deepEqual(f.r.view(b, buy).leak, leak);
    f.r.view(a, bet("manual", "dump", 25, 5, false));
    f.restart();
    assert.deepEqual(f.r.view(a).leak, leak);
    assert.ok(!("hits" in leak));
    const view = f.r.view(a);
    assert.ok(!("rounding" in view.ticket) && !("hitTime" in view.ticket) && !("market" in view));
    f.at(106000 + market().durationMs + 5);
    assert.equal(f.r.view(a).ledger[0].net, -30);
    assert.equal(f.r.view(b).ledger[0].net, -5);
    assert.equal(f.r.transactions(0, 100).filter(m => m.kind === "loss").length, 1);
});
test("expired sessions, stale requests, insufficient funds and clock rollback", t => {
    const f = fixture(t), a = f.r.exchange(f.r.issue("a")), unused = f.r.issue("b");
    f.r.atomic(() => f.r.move("a", null, null, "test_adjustment", -249990, 100000));
    assert.throws(() => f.r.view(a, bet("too-much", "pump")), /Insufficient/);
    assert.equal(f.r.view(a).ticket, null);
    assert.equal(f.r.view(a).balance, 0.10);
    assert.throws(() => f.r.view(a, { type: "leak", tier: 1, id: "bad", roundId: 1 }), /Insufficient/);
    assert.equal(f.r.view(a).leak, null);
    f.at(106010);
    f.r.tick();
    f.at(100010);
    f.restart();
    assert.equal(f.r.view(a).phase, "running");
    assert.throws(() => f.r.view(a, bet("late", "pump", 0.1)), /closed/);
    f.at(200000);
    assert.throws(() => f.r.exchange(unused), /Expired/);
    f.at(90000000);
    assert.throws(() => f.r.view(a), /expired/);
});
