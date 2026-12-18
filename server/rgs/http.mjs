import { createHash, timingSafeEqual } from "node:crypto";
import { createReadStream, realpathSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { ApiError } from "./store.mjs";
const hash = value => createHash("sha256").update(value).digest();
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
    ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp",
    ".ico": "image/x-icon", ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".json": "application/json" };
const exchangePage = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Launch PUMP</title>
<p role="status">Opening your PUMP session…</p><script src="/rgs/launch.js" defer></script></html>`;
const exchangeScript = `(async () => {
    const token = location.hash.slice(1);
    history.replaceState(null, "", "/launch");
    try {
        const res = await fetch("/rgs/v1/session", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token})});
        if (!res.ok) throw Error();
        location.replace("/");
    } catch { document.querySelector("p").textContent="Launch expired or unavailable. Request a new operator launch link."; }
})();`;
async function body(req) {
    if ((req.headers["content-type"] ?? "").split(";")[0].trim() !== "application/json")
        throw new ApiError(415, "Expected application/json");
    const chunks = [];
    let bytes = 0;
    for await (const part of req) {
        const b = Buffer.from(part);
        bytes += b.length;
        if (bytes > 4096)
            throw new ApiError(413, "Request too large");
        chunks.push(b);
    }
    try {
        const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!data || Array.isArray(data) || typeof data !== "object")
            throw Error();
        return data;
    }
    catch {
        throw new ApiError(400, "Invalid JSON object");
    }
}
function integer(query, name, fallback, min, max) {
    const raw = query.get(name) ?? String(fallback), n = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(n) || n < min || n > max)
        throw new ApiError(400, "Invalid " + name);
    return n;
}
export function handler(store, { origin, operatorKey, dist }) {
    const expected = hash("Bearer " + operatorKey);
    const secure = new URL(origin).protocol === "https:" ? "; Secure" : "";
    const root = realpathSync(dist);
    return async (req, res) => {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Referrer-Policy", "no-referrer");
        function json(status, data) {
            res.writeHead(status, { "Content-Type": "application/json" });
            res.end(JSON.stringify(data));
        }
        try {
            const { pathname, searchParams } = new URL(req.url, origin);
            if (req.headers.host !== new URL(origin).host)
                throw new ApiError(403, "Host mismatch");
            if (pathname.startsWith("/rgs/v1/operator/")) {
                if (!timingSafeEqual(expected, hash(req.headers.authorization ?? "")))
                    throw new ApiError(401, "Operator authentication required");
                if (pathname === "/rgs/v1/operator/launch" && req.method === "POST") {
                    const { playerId } = await body(req);
                    return json(201, { launchUrl: origin + "/launch#" + store.issue(playerId), expiresInSeconds: 60 });
                }
                if (pathname === "/rgs/v1/operator/transactions" && req.method === "GET") {
                    const after = integer(searchParams, "after", 0, 0, Number.MAX_SAFE_INTEGER);
                    const rows = store.transactions(after, integer(searchParams, "limit", 100, 1, 500));
                    return json(200, { currency: "USD_PLAY", transactions: rows, nextAfter: rows.at(-1)?.id ?? after });
                }
                throw new ApiError(404, "Unknown operator endpoint");
            }
            if (req.method === "POST" && req.headers.origin && req.headers.origin !== origin)
                throw new ApiError(403, "Origin mismatch");
            if (pathname === "/rgs/v1/session" && req.method === "POST") {
                const session = store.exchange((await body(req)).token);
                res.setHeader("Set-Cookie", `pump_rgs=${session}; Path=/api; Max-Age=86400; HttpOnly; SameSite=Lax${secure}`);
                return json(200, { game: "PUMP", currency: "USD_PLAY" });
            }
            if (pathname === "/api/pump" && ["POST", "GET"].includes(req.method)) {
                const token = /(?:^|;\s*)pump_rgs=([a-zA-Z0-9_-]{43})(?:;|$)/.exec(req.headers.cookie ?? "")?.[1];
                const command = req.method === "POST" ? await body(req) : null;
                return json(200, store.view(token, command, Number(req.headers["x-history-id"] ?? -1)));
            }
            if (req.method !== "GET" && req.method !== "HEAD")
                throw new ApiError(405, "Method unavailable");
            if (pathname === "/launch" || pathname === "/rgs/launch.js") {
                const html = pathname === "/launch";
                res.setHeader("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; base-uri 'none'");
                res.setHeader("Content-Type", html ? types[".html"] : types[".js"]);
                return res.end(html ? exchangePage : exchangeScript);
            }
            if (pathname === "/health")
                return json(200, { status: "ok", game: "PUMP", mode: "sandbox" });
            const path = resolve(root, "." + (pathname === "/" ? "/index.html" : decodeURIComponent(pathname)));
            if (!path.startsWith(root + sep) || !Object.hasOwn(types, extname(path)))
                throw new ApiError(404, "Unknown resource");
            let file, size;
            try {
                file = realpathSync(path);
                const stat = statSync(file);
                if (!file.startsWith(root + sep) || !stat.isFile())
                    throw Error();
                size = stat.size;
            }
            catch {
                throw new ApiError(404, "Unknown resource");
            }
            res.writeHead(200, { "Content-Type": types[extname(path)], "Content-Length": size });
            if (req.method === "HEAD")
                return res.end();
            createReadStream(file).on("error", () => res.destroy()).pipe(res);
        }
        catch (e) {
            if (!(e instanceof ApiError))
                console.error("RGS request failed:", e.name);
            json(e.status ?? 500, e instanceof ApiError ? { error: e.message } : { error: "Table unavailable" });
        }
    };
}
