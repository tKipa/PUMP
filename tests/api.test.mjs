import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { tableApi } from "../server/api.mjs";

test("two HTTP sessions share a round, keep private wallets, and retry a command once", async () => {
    const api = tableApi();
    async function request(method, cookie, body) {
        const headers = {};
        const req = Object.assign(Readable.from(body ? [JSON.stringify(body)] : []),
            { socket: {}, url: "/api/pump", method, headers: { cookie, "content-type": "application/json" } });
        const response = { setHeader: (key, value) => { headers[key] = value; },
            end: value => { response.body = JSON.parse(value); } };
        await api(req, response, () => assert.fail());
        return { ...response, cookie: headers["Set-Cookie"]?.split(";")[0] };
    }
    const a = await request("GET"), b = await request("GET");
    assert.notEqual(a.cookie, b.cookie);
    const roundId = a.body.roundId;
    assert.equal(roundId, b.body.roundId);
    assert.equal(a.body.seed, null);
    const bet = { roundId, id: "a1", type: "place", amount: 25, side: "pump", autoCashout: 2, autoEnabled: true };
    const placed = await request("POST", a.cookie, bet);
    assert.equal(placed.body.balance,2475);
    assert.ok(!("hitTime" in placed.body.ticket) && !("round" in placed.body));
    for (const cmd of [{ ...bet, id: "a2", type: "cancel" }, bet])
        assert.equal((await request("POST", a.cookie, cmd)).body.balance,2500);
    assert.equal((await request("GET", b.cookie)).body.ticket,null);
    assert.equal((await request("POST", undefined, bet)).statusCode,409);
});
