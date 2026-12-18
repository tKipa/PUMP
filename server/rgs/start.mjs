import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, realpathSync } from "node:fs";
import { resolve, sep } from "node:path";
import { RgsStore } from "./store.mjs";
import { handler } from "./http.mjs";
process.umask(0o077);
const port = Number(process.env.RGS_PORT ?? 4180), host = process.env.RGS_HOST ?? "127.0.0.1";
const url = new URL(process.env.RGS_PUBLIC_ORIGIN ?? ("http://127.0.0.1:" + port));
if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
    throw Error("A public origin must use HTTPS through a TLS reverse proxy");
const localMode = process.argv.includes("--local");
if (localMode && (host !== "127.0.0.1" || url.origin !== "http://127.0.0.1:" + port))
    throw Error("Local sandbox requires a loopback listener and origin");
const operatorKey = localMode ? randomBytes(32).toString("hex") : process.env.RGS_OPERATOR_KEY;
if (!operatorKey || Buffer.byteLength(operatorKey) < 32)
    throw Error("Set a random RGS_OPERATOR_KEY of at least 32 bytes");
const dist = realpathSync(resolve("dist"));
if (JSON.parse(readFileSync(resolve(dist, "pump-table.json"), "utf8")).mode !== "table")
    throw Error("Build the server-connected client with npm run build:table");
const data = resolve(process.env.RGS_DATA_DIR ?? ".pump-rgs");
mkdirSync(data, { recursive: true, mode: 0o700 });
if (realpathSync(data) === dist || realpathSync(data).startsWith(dist + sep))
    throw Error("Choose a private data directory outside the public build");
const store = new RgsStore(resolve(data, "pump.sqlite"));
const server = createServer(handler(store, { origin: url.origin, operatorKey, dist }));
server.requestTimeout = 10000;
server.headersTimeout = 8000;
const heartbeat = setInterval(() => {
    try {
        store.tick();
    }
    catch (e) {
        console.error("RGS settlement paused:", e.name);
        shutdown(1);
    }
}, 100);
let closing = false;
function shutdown(code) {
    if (closing)
        return;
    closing = true;
    clearInterval(heartbeat);
    server.close(() => { store.close(); process.exit(code); });
}
server.listen(port, host, () => {
    console.log("PUMP sandbox RGS listening at " + url.origin);
    if (!localMode)
        return;
    function printLinks() {
        for (const player of ["player-001", "player-002"]) {
            console.log(player + "  " + url.origin + "/launch#" + store.issue(player));
        }
        console.log("Open within 60 seconds in separate browser profiles. Press Enter for fresh links or Ctrl-C to stop.");
    }
    printLinks();
    if (process.stdin.isTTY) {
        const input = createInterface({ input: process.stdin, output: process.stdout });
        input.on("line", printLinks);
        input.on("SIGINT", () => shutdown(0));
    }
});
process.on("SIGTERM", () => shutdown(0));
process.on("SIGINT", () => shutdown(0));
