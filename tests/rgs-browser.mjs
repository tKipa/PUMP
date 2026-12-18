import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright-core";
const origin = "http://127.0.0.1:4189", key = randomBytes(32).toString("hex");
const data = await mkdtemp(join(tmpdir(), "pump-browser-"));
let proc, browser;
async function start() {
    proc = spawn(process.execPath, ["server/rgs/start.mjs"], { stdio: "inherit", env: {
            ...process.env, RGS_PORT: "4189", RGS_PUBLIC_ORIGIN: origin, RGS_OPERATOR_KEY: key, RGS_DATA_DIR: data
        } });
    for (let i = 0; i < 100; i++) {
        if (proc.exitCode !== null)
            throw Error("RGS failed to start");
        if (await fetch(origin + "/health").then(r => r.ok).catch(() => false))
            return;
        await new Promise(r => setTimeout(r, 60));
    }
    throw Error("Timed out starting the RGS");
}
async function stop(signal) {
    if (!proc || proc.exitCode !== null || proc.signalCode !== null)
        return;
    const stopped = once(proc, "exit");
    proc.kill(signal);
    await stopped;
}
try {
    await start();
    assert.equal((await fetch(origin + "/api/pump")).status, 401);
    const path = "/rgs/v1/operator/launch", body = JSON.stringify({ playerId: "operator-smoke" });
    assert.equal((await fetch(origin + path, { method: "POST", headers: { "Content-Type": "application/json" }, body })).status, 401);
    const headers = { "Content-Type": "application/json", Authorization: "Bearer " + key };
    const launch = await fetch(origin + path, { method: "POST", headers, body });
    assert.equal(launch.status, 201);
    const { launchUrl } = await launch.json();
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const page = await browser.newPage(), errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(launchUrl);
    await page.getByRole("button", { name: /Yes, I’m 18/ }).click();
    await page.waitForFunction(async () => {
        const r = await fetch("/api/pump"), v = await r.json();
        return v.phase === "betting" && v.countdown > 3500;
    }, null, { timeout: 90000 });
    const panel = page.getByRole("region", { name: "PUMP bet panel" });
    await panel.getByRole("button", { name: /^Pump —/ }).click();
    await panel.getByRole("button", { name: /^CANCEL —/ }).click();
    await panel.getByRole("button", { name: /^Pump —/ }).waitFor();
    await page.getByRole("button", { name: "Insider Leak", exact: true }).click();
    await page.getByRole("button", { name: /Buy WHISPER leak/ }).click();
    await page.getByRole("button", { name: /WHISPER · 65%/ }).waitFor();
    await stop("SIGKILL");
    await start();
    const state = await (await page.request.get(origin + "/api/pump")).json();
    assert.equal(state.balance, 2495);
    const tx = await (await fetch(origin + "/rgs/v1/operator/transactions", { headers })).json();
    assert.deepEqual(tx.transactions.map(x => x.kind), ["sandbox_opening", "stake", "refund", "leak_fee"]);
    assert.ok(tx.transactions.every(x => x.player === "operator-smoke"));
    assert.deepEqual(errors, []);
}
finally {
    await browser?.close();
    await stop("SIGTERM");
    await rm(data, { recursive: true, force: true });
}
