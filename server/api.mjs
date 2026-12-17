import { randomUUID } from "node:crypto";
import { DemoTable, newPlayer } from "../src/lib/demo-table.js";
import { drawMarket } from "../src/lib/directional-market.js";
import { stream } from "./entropy.mjs";

export function tableApi() {
    const tickets = stream(), sessions = new Map();
    const table = new DemoTable(performance.now(), () => ({ round: drawMarket(stream()) }), tickets);
    const heartbeat = setInterval(() => {
        const now = performance.now();
        table.advance(now);
        for (const [id, s] of sessions) if (now - s.seen > 86400000 && !table.players.has(s.player))
            sessions.delete(id);
    }, 250);
    heartbeat.unref();
    return async (req, res, next) => {
        if (req.url?.split("?")[0] !== "/api/pump") return next();
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Type", "application/json");
        if (!["GET", "POST"].includes(req.method)) { res.statusCode = 405; return res.end("{}"); }
        const token = /(?:^|;\s*)pump_demo=([a-f0-9-]{36})(?:;|$)/.exec(req.headers.cookie ?? "")?.[1];
        let s = sessions.get(token);
        if (!s) {
            if (req.method === "POST") { res.statusCode = 409; return res.end("{}"); }
            const key = randomUUID();
            s = { player: newPlayer(), seen: performance.now(), lastSeq: 0 };
            sessions.set(key, s);
            res.setHeader("Set-Cookie", `pump_demo=${key}; Path=/api; HttpOnly; SameSite=Strict${req.socket.encrypted ? "; Secure" : ""}`);
        }
        try {
            if (req.method === "POST") {
                if (req.headers["content-type"] !== "application/json") throw Error();
                let body = "";
                for await (const chunk of req) { body += chunk; if (body.length > 4096) throw Error(); }
                const cmd = JSON.parse(body);
                if (typeof cmd.id !== "string" || !/^[a-zA-Z0-9-]{1,64}$/.test(cmd.id)) throw Error();
                table.advance(performance.now());
                if (s.commandRound !== table.id) { s.ids = new Set(); s.commandRound = table.id; }
                if (cmd.roundId === table.id && !s.ids.has(cmd.id) && s.ids.size < 256) {
                    s.ids.add(cmd.id);
                    table.act(s.player, cmd, performance.now());
                }
            }
            s.seen = performance.now();
            const view = table.view(s.player, s.seen, Number(req.headers["x-history-id"] ?? -1));
            res.end(JSON.stringify({ ...view, seq: ++s.lastSeq }));
        } catch {
            res.statusCode = 400;
            res.end("{}");
        }
    };
}
