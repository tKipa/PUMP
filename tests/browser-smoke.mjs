import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const port = 4179;
const host = "http://127.0.0.1:" + port;
const preview = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview",
    "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { stdio: "inherit" });
let browser;
try {
    for (let attempt = 0; attempt < 100; attempt++) {
        if (await fetch(host).then(r => r.ok).catch(() => false)) break;
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(host);
    await page.getByRole("button", { name: /Yes, I’m 18/ }).click();
    const pump = page.getByRole("region", { name: "PUMP bet panel" });
    await pump.getByRole("button", { name: /^Pump —/ }).click();
    await pump.getByRole("button", { name: /^CANCEL —/ }).click();
    await pump.getByRole("button", { name: /^Pump —/ }).waitFor();
    await page.getByRole("button", { name: "Insider Leak", exact: true }).click();
    await page.getByRole("button", { name: /Buy WHISPER leak/ }).click();
    await page.getByRole("button", { name: /WHISPER · 65%/ }).waitFor();
    const balance = await page.locator(".pump-main-topbar").innerText();
    assert.match(balance, /2,495\.00/);
    assert.deepEqual(errors, []);
} finally {
    await browser?.close();
    preview.kill();
}
