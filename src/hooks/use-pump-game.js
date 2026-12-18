import { useCallback, useEffect, useRef, useState } from "react";
import { BOT_NAMES, CHAT_LINES, emptyBet, MAX_MULTIPLIER, MAX_STAKE_USD, MIN_STAKE_USD, roundUsd } from "@/lib/pump-engine";
import { localDemo, newPlayer } from "@/lib/demo-table";
import { installAudioLifecycle, playBetClick, playCancelClick, playCashout, playCrash, playRoundStart, setSfxMuted } from "@/lib/sfx";

const serverMode = import.meta.env.DEV || import.meta.env.MODE === "table";
const initial = { phase: "connecting", roundId: 0, value: 0, countdown: 0, elapsed: 0,
    history: [], balance: 2500, ticket: null, leak: null };
let uid = 1;

export function usePumpGame() {
    const [view, setView] = useState(initial);
    const [error, setError] = useState("");
    const latest = useRef(initial);
    const local = useRef(null);
    const wallet = useRef(null);
    const queue = useRef(Promise.resolve());
    const [fixedSeed, setFixedSeed] = useState(null);
    const [points, setPoints] = useState([{ t: 0, v: 0 }]);
    const [drafts, setDrafts] = useState(() => ({ pump: emptyBet(25, 5), dump: emptyBet(25, 3) }));
    const [bots, setBots] = useState([]);
    const [chat, setChat] = useState([]);
    const [muted, setMuted] = useState(() => window.localStorage.getItem("pump.muted") === "1");
    const mute = useRef(muted);
    mute.current = muted;
    useEffect(() => installAudioLifecycle(), []);
    useEffect(() => {
        setSfxMuted(muted);
        window.localStorage.setItem("pump.muted", muted ? "1" : "0");
    }, [muted]);

    const sync = useCallback(async cmd => {
        const before = latest.current, historyId = before.history[0]?.id ?? 0;
        let next;
        if (serverMode) {
            const res = await fetch("/api/pump", { method: cmd ? "POST" : "GET", cache: "no-store",
                headers: { "Content-Type": "application/json", "X-History-Id": String(historyId) },
                body: cmd ? JSON.stringify(cmd) : undefined });
            if (!res.ok) {
                const message = (await res.json().catch(() => ({}))).error;
                const failure = new Error(message ?? "Table unavailable");
                failure.status = res.status;
                throw failure;
            }
            next = await res.json();
        } else {
            const now = performance.now();
            local.current ??= localDemo(now);
            wallet.current ??= newPlayer();
            if (cmd) local.current.table.act(wallet.current, cmd, now);
            next = local.current.table.view(wallet.current, now, historyId);
        }
        const old = latest.current;
        next.history ??= old.history;
        if (!mute.current) {
            if (old.phase !== next.phase && next.phase === "running") playRoundStart();
            if (old.phase !== next.phase && next.phase === "crashed") playCrash();
            if (!old.ticket && next.ticket) playBetClick(next.ticket.side);
            if (old.ticket && !next.ticket && old.roundId === next.roundId) playCancelClick();
            if (next.ticket?.cashedAt != null && old.ticket?.cashedAt == null) playCashout();
        }
        latest.current = next;
        setView(next);
        setError("");
        if (next.roundId !== old.roundId) {
            setBots([]);
            setPoints([{ t: 0, v: 0 }]);
        }
        if (next.phase === "crashed" && next.history[0]) setPoints(next.history[0].curve);
        if (next.phase === "running") {
            setPoints(prev => [...(prev.length > 1200 ? prev.filter((_, i) => i % 2 === 0) : prev),
                { t: next.elapsed, v: next.value }]);
            const side = next.value > 0 ? "pump" : next.value < 0 ? "dump" : null;
            setBots(prev => prev.map(b => b.side === side && b.cashedAt === null &&
                Math.random() < 0.006 * (1 + Math.abs(next.value))
                ? { ...b, cashedAt: 1 + Math.abs(next.value) } : b));
        }
    }, []);
    // Serialize reads and actions so an older response cannot undo a settlement.
    const refresh = useCallback(cmd => {
        queue.current = queue.current.then(() => sync(cmd)).catch(failure => {
            setError(failure.status && failure.status < 500 ? failure.message : "Connection lost. Reconnecting to the demo table…");
        });
        return queue.current;
    }, [sync]);
    useEffect(() => {
        let stopped = false, timer;
        const poll = async () => {
            await refresh();
            if (!stopped) timer = setTimeout(poll, serverMode ? 80 : 24);
        };
        poll();
        return () => { stopped = true; clearTimeout(timer); };
    }, [refresh]);
    useEffect(() => {
        if (view.phase !== "betting") return;
        const timer = setInterval(() => setBots(prev => prev.length >= 22 ? prev : [{
            id: uid++, user: BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)],
            side: Math.random() < 0.5 ? "pump" : "dump", cashedAt: null,
            amount: Math.round(5 + Math.random() * (MAX_STAKE_USD - 5)),
        }, ...prev]), 320);
        return () => clearInterval(timer);
    }, [view.phase]);
    useEffect(() => {
        const timer = setInterval(() => setChat(prev => [...prev, { id: uid++,
            user: BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)],
            text: CHAT_LINES[Math.floor(Math.random() * CHAT_LINES.length)] }].slice(-60)), 3500);
        return () => clearInterval(timer);
    }, []);
    const send = cmd => refresh({ ...cmd, roundId: view.roundId, id: crypto.randomUUID() });
    function updateBet(side, patch) {
        if (view.ticket || view.phase !== "betting") return;
        const next = { ...drafts[side], ...patch };
        next.amount = roundUsd(Math.max(MIN_STAKE_USD, Math.min(MAX_STAKE_USD, next.amount)));
        next.autoCashout = roundUsd(Math.max(1.1, Math.min(MAX_MULTIPLIER, next.autoCashout)));
        setDrafts(old => ({ ...old, [side]: next }));
    }
    const { ticket } = view;
    return { ...view, error, serverMode, points, chat, muted, setMuted, fixedSeed, updateBet,
        pump: ticket?.side === "pump" ? ticket : drafts.pump,
        dump: ticket?.side === "dump" ? ticket : drafts.dump,
        multiplier: 1 + Math.abs(view.value),
        activeSide: view.value > 0 ? "pump" : view.value < 0 ? "dump" : null,
        liveBets: ticket ? [{ ...ticket, id: "player", user: "You" }, ...bots] : bots,
        cancelBet: side => send({ type: "cancel", side }),
        cashout: side => send({ type: "cashout", side }),
        placeBet: side => send({ ...drafts[side], side, type: "place" }),
        buyLeak: tier => send({ type: "leak", tier: tier.id }),
        sendChat: text => setChat(prev => [...prev, { user: "You", id: uid++, text }].slice(-60)),
        fairHash: view.hash, pendingHash: view.hash, pendingSeed: view.seed, roundSeed: view.seed,
        setFixedSeed: s => { if (local.current?.lock(s, performance.now())) { setFixedSeed(s); refresh(); } },
    };
}
