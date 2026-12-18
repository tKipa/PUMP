import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const data = await mkdtemp(join(tmpdir(), "pump-init-"));
const origin = "http://127.0.0.1:4190";
const service = spawn(process.execPath, ["server/rgs/start.mjs", "--local"], {
    cwd: "bundle",
    env: { ...process.env, RGS_PORT: "4190", RGS_DATA_DIR: data },
    stdio: ["ignore", "pipe", "inherit"]
});
const exit = once(service, "exit");
const timer = setTimeout(() => service.kill(), 15000);
try {
    const links = [];
    const lines = createInterface({ input: service.stdout });
    for await (const line of lines) {
        if (line.startsWith("player-"))
            links.push(new URL(line.split("  ")[1]));
        if (links.length === 2)
            break;
    }
    assert.equal(links.length, 2);
    assert.equal((await fetch(origin)).status, 200);
    const sessions = [];
    for (const link of links) {
        assert.equal(link.origin, origin);
        const exchange = () => fetch(origin + "/rgs/v1/session", {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: origin },
            body: JSON.stringify({ token: link.hash.slice(1) })
        });
        const response = await exchange();
        assert.equal(response.status, 200);
        sessions.push(response.headers.get("set-cookie").split(";")[0]);
        assert.equal((await exchange()).status, 401);
    }
    assert.notEqual(sessions[0], sessions[1]);
    const views = await Promise.all(sessions.map(async (cookie) => {
        const response = await fetch(origin + "/api/pump", { headers: { cookie } });
        assert.equal(response.status, 200);
        return response.json();
    }));
    assert.equal(views[0].roundId, views[1].roundId);
    assert.equal(views[0].balance, 2500);
}
finally {
    clearTimeout(timer);
    service.kill();
    await exit;
    await rm(data, { recursive: true, force: true });
}
