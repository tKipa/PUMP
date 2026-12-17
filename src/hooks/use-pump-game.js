import { useCallback, useEffect, useRef, useState } from "react";
import { playBetClick, playCancelClick, playCashout, playCrash, playRoundStart, setSfxMuted, installAudioLifecycle } from "@/lib/sfx";
import { BETTING_MS, cappedPayout, MIN_STAKE_USD, MAX_STAKE_USD, MAX_MULTIPLIER, isValidStake, roundUsd, BOT_NAMES, CHAT_LINES, CRASHED_MS, HINTS, emptyBet, hashSeed, marketValue, mulberry, multiplierFrom, rollRound, roundOutcome, sideOf, } from "@/lib/pump-engine";
let uid = 1;
const nextId = () => uid++;
export function usePumpGame() {
    const [phase, setPhase] = useState("betting");
    const [countdown, setCountdown] = useState(BETTING_MS);
    const [value, setValue] = useState(0);
    const [points, setPoints] = useState([{ t: 0, v: 0 }]);
    const pointsRef = useRef([{ t: 0, v: 0 }]);
    const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
    // seed of the upcoming round, committed during betting so a pre-round leak
    // can be graded against the real outcome
    const [pendingSeed, setPendingSeed] = useState(() => Math.floor(Math.random() * 1e9));
    const [history, setHistory] = useState([]);
    const [balance, setBalance] = useState(2500);
    const [pump, setPump] = useState(() => emptyBet(25, 5));
    const [dump, setDump] = useState(() => emptyBet(25, 3));
    const [liveBets, setLiveBets] = useState([]);
    const [hint, setHint] = useState(null);
    const [chat, setChat] = useState([]);
    const [muted, setMuted] = useState(false);
    const mutedRef = useRef(muted);
    mutedRef.current = muted;
    /** play an SFX only when sound is on */
    const sfx = useCallback((fn) => {
        if (!mutedRef.current)
            fn();
    }, []);
    useEffect(() => installAudioLifecycle(), []);
    // restore + persist the mute preference
    useEffect(() => {
        if (typeof window === "undefined")
            return;
        const saved = window.localStorage.getItem("pump.muted");
        if (saved === "0")
            setMuted(false);
        else if (saved === "1")
            setMuted(true);
    }, []);
    useEffect(() => {
        setSfxMuted(muted);
        if (typeof window === "undefined")
            return;
        window.localStorage.setItem("pump.muted", muted ? "1" : "0");
    }, [muted]);
    const startedAt = useRef(0);
    const seedRef = useRef(seed);
    seedRef.current = seed;
    const crashMs = useRef(4000);
    const crashMultRef = useRef(1);
    const pendingSeedRef = useRef(pendingSeed);
    pendingSeedRef.current = pendingSeed;
    // test mode: a fixed seed makes every round (and its leak roll) reproducible
    const [fixedSeed, setFixedSeedState] = useState(null);
    const seedRng = useRef(null);
    const nextSeedValue = () => Math.floor((seedRng.current ? seedRng.current() : Math.random()) * 1e9);
    const setFixedSeed = useCallback((s) => {
        setFixedSeedState(s);
        seedRng.current = s === null ? null : mulberry(s);
        const first = s === null ? Math.floor(Math.random() * 1e9) : Math.floor(seedRng.current() * 1e9);
        setPendingSeed(first);
        pendingSeedRef.current = first;
    }, []);
    const raf = useRef(null);
    const phaseRef = useRef("betting");
    phaseRef.current = phase;
    const settle = useCallback((side, mult, state, setState) => {
        const current = side === "pump" ? pumpRef : dumpRef;
        // Prevent duplicate manual/auto settlement before React commits.
        if (!current.current.placed || current.current.cashedAt !== null || !state.placed || state.cashedAt !== null)
            return;
        const payout = cappedPayout(state.amount, mult);
        const settled = { ...state, cashedAt: mult, won: payout };
        current.current = settled;
        sfx(playCashout);
        setState(settled);
        setBalance((b) => roundUsd(b + payout));
        setLiveBets((prev) => prev.map((b) => (b.user === "You" && b.side === side ? { ...b, cashedAt: mult } : b)));
    }, [sfx]);
    const cashout = useCallback((side) => {
        if (phaseRef.current !== "running")
            return;
        const v = valueRef.current;
        if (sideOf(v) !== side)
            return;
        const mult = multiplierFrom(v);
        if (side === "pump")
            settle("pump", mult, pumpRef.current, setPump);
        else
            settle("dump", mult, dumpRef.current, setDump);
    }, [settle]);
    const valueRef = useRef(0);
    const pumpRef = useRef(pump);
    const dumpRef = useRef(dump);
    pumpRef.current = pump;
    dumpRef.current = dump;
    // ---- round lifecycle -------------------------------------------------
    const startRound = useCallback(() => {
        const s = pendingSeedRef.current;
        setSeed(s);
        seedRef.current = s;
        const rolled = rollRound(s);
        crashMs.current = rolled.durationMs;
        crashMultRef.current = rolled.multiplier;
        startedAt.current = performance.now();
        setPoints([{ t: 0, v: 0 }]);
        pointsRef.current = [{ t: 0, v: 0 }];
        setValue(0);
        valueRef.current = 0;
        setHint(null);
        setPhase("running");
        sfx(playRoundStart);
    }, [sfx]);
    const endRound = useCallback(() => {
        const v = valueRef.current;
        const mult = multiplierFrom(v);
        const curve = pointsRef.current.slice();
        const durationMs = curve.length ? curve[curve.length - 1].t : 0;
        setPhase("crashed");
        sfx(playCrash);
        setHistory((h) => [
            {
                side: sideOf(v),
                multiplier: mult,
                id: nextId(),
                curve,
                durationMs,
                seed: seedRef.current,
                endedAt: Date.now(),
            },
            ...h,
        ].slice(0, 50));
    }, [sfx]);
    const beginBetting = useCallback(() => {
        setPendingSeed(nextSeedValue());
        setPump((b) => ({ ...b, placed: false, cashedAt: null, won: null }));
        setDump((b) => ({ ...b, placed: false, cashedAt: null, won: null }));
        setLiveBets([]);
        setPhase("betting");
        setCountdown(BETTING_MS);
        setPoints([{ t: 0, v: 0 }]);
        pointsRef.current = [{ t: 0, v: 0 }];
        setValue(0);
        valueRef.current = 0;
        if (Math.random() < 0.55) {
            const h = HINTS[Math.floor(Math.random() * HINTS.length)];
            const conf = [51, 53, 55][Math.floor(Math.random() * 3)];
            setTimeout(() => setHint({ ...h, confidence: conf }), 900);
            setTimeout(() => setHint(null), 4900);
        }
    }, []);
    // betting countdown
    useEffect(() => {
        if (phase !== "betting")
            return;
        const started = performance.now();
        const i = window.setInterval(() => {
            const left = BETTING_MS - (performance.now() - started);
            if (left <= 0) {
                setCountdown(0);
                window.clearInterval(i);
                startRound();
            }
            else
                setCountdown(left);
        }, 80);
        return () => window.clearInterval(i);
    }, [phase, startRound]);
    // crashed -> betting
    useEffect(() => {
        if (phase !== "crashed")
            return;
        const t = window.setTimeout(beginBetting, CRASHED_MS);
        return () => window.clearTimeout(t);
    }, [phase, beginBetting]);
    // running loop
    useEffect(() => {
        if (phase !== "running")
            return;
        const loop = () => {
            const elapsed = performance.now() - startedAt.current;
            if (elapsed >= crashMs.current) {
                // land the line exactly on the drawn crash multiplier
                const t = crashMs.current;
                const raw = marketValue(t, seed);
                const sign = raw < 0 ? -1 : 1;
                const finalV = sign * Math.max(0, crashMultRef.current - 1);
                valueRef.current = finalV;
                setValue(finalV);
                const fin = pointsRef.current.slice();
                fin.push({ t, v: finalV });
                pointsRef.current = fin;
                setPoints(fin);
                endRound();
                return;
            }
            const v = marketValue(elapsed, seed);
            valueRef.current = v;
            setValue(v);
            const prevPts = pointsRef.current;
            // keep the whole round (from 0) so the line always starts at round start;
            // thin older points instead of dropping them
            const nextPts = prevPts.length > 1200 ? prevPts.filter((_, i) => i === 0 || i % 2 === 1) : prevPts.slice();
            nextPts.push({ t: elapsed, v });
            pointsRef.current = nextPts;
            setPoints(nextPts);
            const mult = multiplierFrom(v);
            const side = sideOf(v);
            const mine = side === "pump" ? pumpRef.current : dumpRef.current;
            if (mine.placed && mine.cashedAt === null && mine.autoEnabled && mult >= mine.autoCashout) {
                settle(side, mult, mine, side === "pump" ? setPump : setDump);
            }
            // bots cash out
            setLiveBets((prev) => prev.map((b) => {
                if (b.cashedAt !== null || b.user === "You" || b.side !== side)
                    return b;
                if (Math.random() < 0.006 * mult)
                    return { ...b, cashedAt: mult };
                return b;
            }));
            raf.current = requestAnimationFrame(loop);
        };
        raf.current = requestAnimationFrame(loop);
        return () => {
            if (raf.current)
                cancelAnimationFrame(raf.current);
        };
    }, [phase, seed, endRound, settle]);
    // bots joining during betting
    useEffect(() => {
        if (phase !== "betting")
            return;
        const i = window.setInterval(() => {
            setLiveBets((prev) => {
                if (prev.length > 22)
                    return prev;
                const r = mulberry(Math.floor(Math.random() * 1e9));
                return [
                    {
                        id: nextId(),
                        user: BOT_NAMES[Math.floor(r() * BOT_NAMES.length)],
                        side: (r() > 0.5 ? "pump" : "dump"),
                        amount: Math.round(5 + r() * (MAX_STAKE_USD - 5)),
                        cashedAt: null,
                    },
                    ...prev,
                ];
            });
        }, 320);
        return () => window.clearInterval(i);
    }, [phase]);
    // ambient chat
    useEffect(() => {
        const i = window.setInterval(() => {
            setChat((c) => [
                ...c,
                {
                    id: nextId(),
                    user: BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)],
                    text: CHAT_LINES[Math.floor(Math.random() * CHAT_LINES.length)],
                },
            ].slice(-60));
        }, 2600 + Math.random() * 2000);
        return () => window.clearInterval(i);
    }, []);
    // ---- player actions ---------------------------------------------------
    const placeBet = useCallback((side) => {
        if (phaseRef.current !== "betting")
            return;
        const state = side === "pump" ? pumpRef.current : dumpRef.current;
        const other = side === "pump" ? dumpRef.current : pumpRef.current;
        if (state.placed || other.placed)
            return;
        if (!isValidStake(state.amount) || state.amount > balance)
            return;
        sfx(() => playBetClick(side));
        setBalance((b) => roundUsd(b - state.amount));
        const set = side === "pump" ? setPump : setDump;
        set({ ...state, placed: true, cashedAt: null, won: null });
        setLiveBets((prev) => [
            { id: nextId(), user: "You", side, amount: state.amount, cashedAt: null },
            ...prev,
        ]);
    }, [balance, sfx]);
    const cancelBet = useCallback((side) => {
        if (phaseRef.current !== "betting")
            return;
        const state = side === "pump" ? pumpRef.current : dumpRef.current;
        if (!state.placed)
            return;
        sfx(playCancelClick);
        setBalance((b) => roundUsd(b + state.amount));
        (side === "pump" ? setPump : setDump)({ ...state, placed: false });
        setLiveBets((prev) => prev.filter((b) => !(b.user === "You" && b.side === side)));
    }, [sfx]);
    const updateBet = useCallback((side, patch) => {
        const set = side === "pump" ? setPump : setDump;
        const current = side === "pump" ? pumpRef : dumpRef;
        const next = { ...current.current, ...patch };
        if ("amount" in patch) {
            if (phaseRef.current !== "betting" || pumpRef.current.placed || dumpRef.current.placed || !Number.isFinite(patch.amount))
                return;
            next.amount = roundUsd(Math.min(MAX_STAKE_USD, Math.max(MIN_STAKE_USD, patch.amount)));
        }
        if ("autoCashout" in patch) {
            if (!Number.isFinite(patch.autoCashout))
                return;
            next.autoCashout = roundUsd(Math.min(MAX_MULTIPLIER, Math.max(1.1, patch.autoCashout)));
        }
        current.current = next;
        set(next);
    }, []);
    const sendChat = useCallback((text) => {
        setChat((c) => [...c, { id: nextId(), user: "You", text }].slice(-60));
    }, []);
    const balanceRef = useRef(balance);
    balanceRef.current = balance;
    const spend = useCallback((cost) => {
        if (balanceRef.current < cost)
            return false;
        balanceRef.current = roundUsd(balanceRef.current - cost);
        setBalance(balanceRef.current);
        return true;
    }, []);
    const multiplier = multiplierFrom(value);
    const activeSide = sideOf(value);
    const nextOutcome = roundOutcome(pendingSeed);
    const totalBet = (pump.placed ? pump.amount : 0) + (dump.placed ? dump.amount : 0);
    return {
        phase,
        countdown,
        value,
        points,
        multiplier,
        activeSide,
        history,
        balance,
        totalBet,
        pump,
        dump,
        liveBets,
        hint,
        chat,
        muted,
        setMuted,
        fairHash: hashSeed(seed),
        /** seed of the round currently on screen — revealed, so the hash can be checked */
        roundSeed: seed,
        /** commitment published before the next round runs */
        pendingHash: hashSeed(pendingSeed),
        /** true side the upcoming round will settle on (used to grade leaks) */
        nextSide: nextOutcome.side,
        /** full committed outcome of the upcoming round */
        nextOutcome,
        pendingSeed,
        fixedSeed,
        setFixedSeed,
        /** RNG for leak rolls — deterministic while a fixed seed is set */
        leakRand: fixedSeed === null ? Math.random : mulberry(pendingSeed ^ 0x5eed),
        placeBet,
        cancelBet,
        updateBet,
        cashout,
        sendChat,
        spend,
    };
}
