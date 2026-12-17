import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, BookOpen, ChevronRight, Eye, Fan, FlaskConical, HelpCircle, Home, MessageCircle, Music, ShieldCheck, Sparkles, User, Volume2, VolumeX, X } from "lucide-react";
import { setSfxMuted, unlockAudio, primeAudio, setMusicEnabled } from "@/lib/sfx";
import { usePumpGame } from "@/hooks/use-pump-game";
import { HOUSE_EDGE, MAX_MULTIPLIER, generateLeak, hashSeed, } from "@/lib/pump-engine";
import { simulateRounds } from "@/lib/leak-sim";
import { useSystemReducedMotion } from "@/hooks/use-reduced-motion";
import { HistoryBar } from "@/components/game/HistoryBar";
import { GameStage } from "@/components/game/GameStage";
import { BetPanel } from "@/components/game/BetPanel";
import { PayoffBreakdown } from "@/components/game/PayoffBreakdown";
import { PayoffHistory } from "@/components/game/PayoffHistory";
import { InfoTabs } from "@/components/game/InfoTabs";
import { HAPTIC_BUY, HAPTIC_CASHOUT, haptic } from "@/lib/haptics";
import { ChatPanel } from "@/components/game/ChatPanel";
import { LeakWindow } from "@/components/game/LeakWindow";
const skins = [
    { id: "cloud", label: "Cloud Gray" },
    { id: "aurora", label: "Aurora Glass" },
    { id: "ocean", label: "Deep Ocean" },
    { id: "violet", label: "Violet Pulse" },
    { id: "sunset", label: "Solar Glass" },
];
export default function LaunchGate() {
    const [phase, setPhase] = useState("loading");
    const heading = useRef(null);
    useEffect(() => {
        const timer = window.setTimeout(() => setPhase("confirm"), 650);
        return () => window.clearTimeout(timer);
    }, []);
    useEffect(() => {
        if (phase === "confirm" || phase === "denied")
            heading.current?.focus();
    }, [phase]);
    if (phase === "accepted")
        return <Game />;
    return (<main className="pump-launch" aria-label="PUMP entry screen">
      <div className="pump-launch-inner">
        <h1 className="pump-launch-title">PUMP</h1>
        <div className="pump-launch-by"><span>by</span><img className="pump-launch-brand" src={`${import.meta.env.BASE_URL}jumpriff-splash.webp`} alt="" width={64} height={64}/><span className="pump-launch-wordmark">jumpriff</span></div>
        <div className="pump-launch-status">
          {phase === "loading" ? (<div role="status" className="pump-launch-loading">Loading<div className="pump-launch-track" aria-hidden="true"/></div>) : phase === "confirm" ? (<>
              <div className="pump-launch-age" aria-hidden="true">18+</div>
              <h2 className="pump-launch-question" tabIndex={-1} ref={heading}>Are you 18 or older?</h2>
              <p className="pump-launch-copy">You must be at least 18 years old to access this demo.</p>
              <div className="pump-launch-actions">
                <button type="button" className="pump-launch-btn" onClick={() => setPhase("denied")}>No, I’m under 18</button>
                <button type="button" className="pump-launch-btn primary" onClick={() => { primeAudio(); setPhase("accepted"); }}>Yes, I’m 18+</button>
              </div>
            </>) : (<>
              <div className="pump-launch-age" aria-hidden="true">18+</div>
              <h2 className="pump-launch-question" tabIndex={-1} ref={heading}>Access restricted</h2>
              <p className="pump-launch-copy">This game is not available to anyone under 18.</p>
            </>)}
        </div>
        <p className="pump-launch-note">Play-money demo · Adults only</p>
      </div>
    </main>);
}
function Game() {
    const game = usePumpGame();
    // Music is opt-in each time the game is opened; never persist ON.
    const [musicOn, setMusicOn] = useState(false);
    const toggleMusic = () => {
        const next = !musicOn;
        setMusicEnabled(next);
        setMusicOn(next);
    };
    const [selectedRound, setSelectedRound] = useState(null);
    const contentRef = useRef(null);
    const trajectoryReturnRef = useRef(null);
    const closeTrajectory = () => {
        setSelectedRound(null);
        requestAnimationFrame(() => trajectoryReturnRef.current?.focus({ preventScroll: true }));
    };
    useEffect(() => {
        if (!selectedRound)
            return;
        contentRef.current?.scrollTo({ top: 0, behavior: "auto" });
        const onKey = (e) => { if (e.key === "Escape")
            closeTrajectory(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [selectedRound]);
    const [skin, setSkin] = useState("cloud");
    useEffect(() => {
        const saved = window.localStorage.getItem("pump.mobile.v6.skin");
        if (skins.some((item) => item.id === saved))
            setSkin(saved);
    }, []);
    const chooseSkin = (value) => {
        setSkin(value);
        window.localStorage.setItem("pump.mobile.v6.skin", value);
    };
    const [chatOpen, setChatOpen] = useState(false);
    const [leakOpen, setLeakOpen] = useState(false);
    const [avatar, setAvatar] = useState(0);
    const avatars = ["◉", "◆", "✦", "▲"];
    useEffect(() => {
        if (!leakOpen)
            return;
        const handle = (e) => { if (e.key === "Escape")
            setLeakOpen(false); };
        window.addEventListener("keydown", handle);
        return () => window.removeEventListener("keydown", handle);
    }, [leakOpen]);
    const [menuOpen, setMenuOpen] = useState(false);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const drawerRef = useRef(null);
    const drawerCloseRef = useRef(null);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [menuTab, setMenuTab] = useState("settings");
    const [leakTier, setLeakTier] = useState(null);
    const [leakAccuracy, setLeakAccuracy] = useState(0);
    const [leakHint, setLeakHint] = useState(null);
    const [leakCost, setLeakCost] = useState(0);
    const [leakNotices, setLeakNotices] = useState([]);
    const [payoffLog, setPayoffLog] = useState([]);
    const [testOpen, setTestOpen] = useState(false);
    const [seedInput, setSeedInput] = useState("12345");
    const [roundsInput, setRoundsInput] = useState("5000");
    const [sim, setSim] = useState(null);
    const [reduceMotionPref, setReduceMotionPref] = useState(null);
    const systemReduced = useSystemReducedMotion();
    const reduceMotion = reduceMotionPref ?? systemReduced;
    const chatRef = useRef(null);
    const menuCardRef = useRef(null);
    const backdropPressRef = useRef(false);
    // keyboard focus stays inside the settings modal while it is open
    useEffect(() => {
        if (!menuOpen)
            return;
        const card = menuCardRef.current;
        if (!card)
            return;
        const previous = document.activeElement;
        const selector = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
        const focusables = () => Array.from(card.querySelectorAll(selector)).filter((el) => el.offsetParent !== null || el === document.activeElement);
        focusables()[0]?.focus();
        const onKey = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                setMenuOpen(false);
                return;
            }
            if (e.key !== "Tab")
                return;
            const list = focusables();
            if (list.length === 0) {
                e.preventDefault();
                return;
            }
            const first = list[0];
            const last = list[list.length - 1];
            const active = document.activeElement;
            const outside = !active || !card.contains(active);
            if (e.shiftKey && (outside || active === first)) {
                e.preventDefault();
                last.focus();
            }
            else if (!e.shiftKey && (outside || active === last)) {
                e.preventDefault();
                first.focus();
            }
        };
        document.addEventListener("keydown", onKey, true);
        return () => {
            document.removeEventListener("keydown", onKey, true);
            previous?.focus?.();
        };
    }, [menuOpen]);
    // Close the top-right drawer with Escape
    useEffect(() => {
        if (!drawerOpen)
            return;
        const previous = document.activeElement;
        drawerCloseRef.current?.focus({ preventScroll: true });
        const onKey = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                setDrawerOpen(false);
                return;
            }
            if (e.key !== "Tab")
                return;
            const items = Array.from(drawerRef.current?.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), [tabindex="0"]') ?? []);
            const first = items[0], last = items[items.length - 1];
            if (!first || !last)
                return;
            if (e.shiftKey && (document.activeElement === first || !drawerRef.current?.contains(document.activeElement))) {
                e.preventDefault();
                last.focus();
            }
            else if (!e.shiftKey && (document.activeElement === last || !drawerRef.current?.contains(document.activeElement))) {
                e.preventDefault();
                first.focus();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => { window.removeEventListener("keydown", onKey); requestAnimationFrame(() => previous?.focus({ preventScroll: true })); };
    }, [drawerOpen]);
    useEffect(() => {
        if (game.phase === "betting") {
            setLeakTier(null);
            setLeakAccuracy(0);
            setLeakHint(null);
            setLeakCost(0);
            setLeakNotices([]);
            chatRef.current?.resetPoll();
        }
    }, [game.phase]);
    // snapshot the settled round into the session payoff log
    const loggedRef = useRef(0);
    useEffect(() => {
        if (game.phase !== "crashed")
            return;
        const last = game.history[0];
        if (!last || loggedRef.current === last.id)
            return;
        loggedRef.current = last.id;
        const staked = (game.pump.placed ? game.pump.amount : 0) + (game.dump.placed ? game.dump.amount : 0);
        const returned = (game.pump.cashedAt !== null ? (game.pump.won ?? 0) : 0) +
            (game.dump.cashedAt !== null ? (game.dump.won ?? 0) : 0);
        if (staked === 0 && leakCost === 0)
            return;
        setPayoffLog((log) => [
            {
                id: last.id,
                leakTier: leakTier?.name ?? null,
                leakCost,
                staked,
                returned,
                net: returned - staked - leakCost,
                side: last.side,
                multiplier: last.multiplier,
            },
            ...log,
        ].slice(0, 50));
    }, [game.phase, game.history, game.pump, game.dump, leakCost, leakTier]);
    // haptics on cash out (manual or auto), when feedback is enabled
    const cashedRef = useRef({ pump: false, dump: false });
    useEffect(() => {
        const pumpCashed = game.pump.cashedAt !== null;
        const dumpCashed = game.dump.cashedAt !== null;
        if ((pumpCashed && !cashedRef.current.pump) ||
            (dumpCashed && !cashedRef.current.dump)) {
            haptic(HAPTIC_CASHOUT, !game.muted && !reduceMotion);
        }
        cashedRef.current = { pump: pumpCashed, dump: dumpCashed };
    }, [game.pump.cashedAt, game.dump.cashedAt, game.muted, reduceMotion]);
    const buyLeak = (tier) => {
        if (leakTier || game.phase !== "betting")
            return;
        if (game.spend(tier.usd)) {
            // graded against the real, already-committed outcome of the coming round
            const leak = generateLeak(game.leakRand, tier, game.nextOutcome);
            setLeakTier(tier);
            setLeakAccuracy(leak.accuracy);
            setLeakCost(tier.usd);
            setLeakHint({
                side: leak.side,
                name: leak.scenario.name,
                text: `${leak.scenario.text} — calls ${leak.side.toUpperCase()} beyond ${tier.threshold.toFixed(1)}x`,
                confidence: leak.accuracy,
            });
            setLeakNotices((n) => [
                {
                    id: Date.now(),
                    tier: tier.name,
                    scenario: `${leak.scenario.name} · ${leak.side.toUpperCase()} > ${tier.threshold.toFixed(1)}x`,
                    accuracy: leak.accuracy,
                },
                ...n,
            ]);
            haptic(HAPTIC_BUY, !game.muted && !reduceMotion);
        }
    };
    const leakOwned = leakTier !== null;
    const hint = leakOwned && leakHint ? { ...leakHint, confidence: leakAccuracy } : null;
    const audioOn = !game.muted;
    const animationOn = !reduceMotion;
    // Effects controls share one state; music is independent.
    const toggleSound = () => {
        const next = !game.muted;
        setSfxMuted(next);
        if (!next)
            unlockAudio();
        game.setMuted(next);
    };
    return (<main className="pump-app">
      <div className="pump-shell" data-skin={skin} data-reduced-motion={reduceMotion}>
        <div className="pump-header" inert={drawerOpen}>
          <HistoryBar history={game.history} selectedRound={selectedRound} onCloseTrajectory={closeTrajectory} onRoundSelect={(round) => {
            trajectoryReturnRef.current = document.activeElement;
            setLeakOpen(false);
            setChatOpen(false);
            setSelectedRound(current => current?.id === round.id ? null : round);
        }} openAll={historyOpen} onOpenAllChange={setHistoryOpen} balance={game.balance} menuOpen={drawerOpen} onMenuToggle={() => { setDrawerOpen((value) => !value); setLeakOpen(false); setSelectedRound(null); setChatOpen(false); }}/>
        </div>

        <div className="pump-content" ref={contentRef} inert={drawerOpen}>
        <div className="pump-stage-wrap">
          <div className="pump-market-frame">
          <div>
          <GameStage phase={game.phase} points={game.points} value={game.value} multiplier={game.multiplier} activeSide={game.activeSide} countdown={game.countdown} hint={hint} showHint={false} showChart={animationOn} reduceMotion={reduceMotion} muted={game.muted} onToggleMute={toggleSound} tools={<div className="pump-market-tools">
                <button type="button" className="pump-leak-status pump-leak-trigger" aria-expanded={leakOpen} onClick={() => { setSelectedRound(null); setChatOpen(false); setLeakOpen(v => !v); }}><Eye className="size-4 shrink-0"/> <span className="pump-leak-label">{leakOwned ? `${leakTier.name} · ${leakAccuracy}%` : "Insider Leak"}</span></button>
                <span className="pump-demo-tag" title="Play money only" aria-label="Demo only — play money only">DEMO ONLY</span>
                <button type="button" onClick={() => { setSelectedRound(null); setLeakOpen(false); setChatOpen(v => !v); }} aria-label={chatOpen ? "Close demo chat" : "Open demo chat"} className="pump-chat-trigger" aria-expanded={chatOpen}><MessageCircle className="size-4"/><span>Chat</span></button>
              </div>}/>

          </div>
          {leakOpen && <div className="pump-leak-overlay"><LeakWindow phase={game.phase} balance={game.balance} leakOwned={leakOwned} hint={hint} onBuyLeak={buyLeak} onClose={() => setLeakOpen(false)}/></div>}
        <ChatPanel ref={chatRef} open={chatOpen} onClose={() => setChatOpen(false)} chat={game.chat} onSend={game.sendChat}/>
          </div>

        </div>

        <BetPanel phase={game.phase} balance={game.balance} onUpdate={game.updateBet} pump={game.pump} dump={game.dump} multiplier={game.multiplier} activeSide={game.activeSide} onPlace={game.placeBet} onCancel={game.cancelBet} onCashout={game.cashout}/>

        <InfoTabs settledRound={game.phase === "crashed" ? game.history[0] ?? null : null} liveBets={game.liveBets} leakNotices={leakNotices} breakdown={<>
                <PayoffBreakdown phase={game.phase} leakCost={leakCost} leakTier={leakOwned ? leakTier.name : null} hintSide={hint?.side ?? null} accuracy={leakAccuracy} pump={game.pump} dump={game.dump} multiplier={game.multiplier}/>
              <PayoffHistory records={payoffLog}/>
            </>}/>
        </div>

        {drawerOpen && (<>
            <button type="button" aria-label="Close menu" onClick={() => setDrawerOpen(false)} className="pump-menu-backdrop"/>
            <div role="dialog" aria-modal="true" aria-label="Game menu" ref={drawerRef} className="pump-menu-drawer">
              <div className="pump-menu-title"><span>GAME MENU</span><button ref={drawerCloseRef} type="button" onClick={() => setDrawerOpen(false)} aria-label="Close game menu"><X size={20}/></button></div>
              {/* Header profile */}
              <div className="flex items-center gap-3 border-b border-border/50 p-3">
                <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-pump/40 to-dump/40">
                  {avatar === 0 ? <User className="size-6 text-white/90"/> : <span className="text-2xl text-white/90" aria-hidden="true">{avatars[avatar]}</span>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-white">demo_74967</div>
                  <div className="text-[10px] text-muted-foreground">Demo player</div>
                </div>
                <button type="button" onClick={() => setAvatar(v => (v + 1) % avatars.length)} className="flex items-center gap-1.5 rounded-full border border-border/60 bg-secondary/40 px-3 py-1.5 text-[10px] font-semibold text-foreground transition-colors hover:bg-secondary active:scale-95">
                  <User className="size-3.5"/>
                  <span>Change Avatar</span>
                </button>
              </div>

              {/* Toggle settings */}
              <div className="flex flex-col border-b border-border/50 p-2">
                <DrawerSwitch icon={<Volume2 className="size-4"/>} label="Sound" checked={audioOn} onToggle={toggleSound}/>
                <DrawerSwitch icon={<Music className="size-4"/>} label="Music" checked={musicOn} onToggle={toggleMusic}/>
                <DrawerSwitch icon={<Fan className="size-4"/>} label="Animation" checked={animationOn} onToggle={() => setReduceMotionPref(!reduceMotion)}/>
              </div>

              {/* Navigation links */}
              <div className="flex flex-1 flex-col overflow-y-auto border-b border-border/50 p-1">
                <DrawerLink icon={<HelpCircle className="size-4 text-foreground"/>} label="How To Play" onClick={() => {
                setDrawerOpen(false);
                setMenuTab("rules");
                setMenuOpen(true);
            }}/>
                <DrawerLink icon={<ShieldCheck className="size-4 text-pump-glow"/>} label="Provably Fair Settings (demo)" onClick={() => {
                setDrawerOpen(false);
                setMenuTab("fair");
                setMenuOpen(true);
            }}/>
              </div>

              <div className="border-b border-border/50 p-1">
                <DrawerLink icon={<Sparkles className="size-4"/>} label="Appearance & options" onClick={() => { setDrawerOpen(false); setMenuTab("settings"); setMenuOpen(true); }}/>
                <DrawerLink icon={<MessageCircle className="size-4"/>} label="Chat & polls" onClick={() => { setDrawerOpen(false); setSelectedRound(null); setLeakOpen(false); contentRef.current?.scrollTo({ top: 0 }); setChatOpen(true); }}/>
              </div>
              {/* Footer */}
              <div className="p-2">
                <button type="button" onClick={() => setDrawerOpen(false)} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-secondary/40 text-xs font-semibold text-foreground transition-colors hover:bg-secondary active:scale-[0.98]">
                  <Home className="size-4"/> Home
                </button>
              </div>
            </div>
          </>)}





        {menuOpen && (<div role="dialog" aria-modal="true" aria-label="Game menu" className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4" onPointerDown={(e) => {
                // only a press that starts AND ends on the backdrop itself closes the menu
                backdropPressRef.current = e.target === e.currentTarget;
            }} onClick={(e) => {
                if (e.target !== e.currentTarget)
                    return;
                if (!backdropPressRef.current)
                    return;
                backdropPressRef.current = false;
                setMenuOpen(false);
            }}>
            <div ref={menuCardRef} className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-2xl border border-border bg-card p-3 shadow-2xl sm:max-h-[85dvh] sm:rounded-2xl" onPointerDown={(e) => {
                backdropPressRef.current = false;
                e.stopPropagation();
            }} onTouchStart={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>

              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-xl">SETTINGS</h2>
                <button type="button" aria-label="Close menu" title="Close menu" onClick={() => setMenuOpen(false)} className="grid size-10 place-items-center rounded-md bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-95">
                  <X className="size-5"/>
                </button>
              </div>

              <div role="tablist" aria-label="Menu options" className="mb-2 grid grid-cols-3 gap-1">
                <MenuTabButton tab="settings" active={menuTab === "settings"} onSelect={setMenuTab} icon={<Sparkles className="size-3.5"/>} label="OPTIONS"/>
                <MenuTabButton tab="fair" active={menuTab === "fair"} onSelect={setMenuTab} icon={<ShieldCheck className="size-3.5"/>} label="FAIR"/>
                <MenuTabButton tab="rules" active={menuTab === "rules"} onSelect={setMenuTab} icon={<BookOpen className="size-3.5"/>} label="RULES"/>
              </div>

              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
                {menuTab === "settings" && (<section role="tabpanel" id="menu-panel-settings" aria-labelledby="menu-tab-settings" className="space-y-2">
        <div className="pump-skin-picker" aria-label="Visual theme">
          {skins.map((item) => <button key={item.id} type="button" aria-pressed={skin === item.id} onClick={() => chooseSkin(item.id)}>{item.label}</button>)}
        </div>

                    <MenuSwitch label="SOUND" description="Pump/Dump clicks and a short round-start notification." checked={audioOn} onToggle={toggleSound} icon={audioOn ? <Volume2 className="size-4 text-pump"/> : <VolumeX className="size-4 text-muted-foreground"/>}/>
                    <MenuSwitch label="MUSIC" description="Quiet, low-pitched background loop. Off on every fresh launch." checked={musicOn} onToggle={toggleMusic} icon={<Music className="size-4"/>}/>
                    <MenuSwitch label="ANIMATION" description="Turn off the live market line; the multiplier and countdown remain visible." checked={animationOn} onToggle={() => setReduceMotionPref(animationOn)} icon={<Sparkles className="size-4 text-pump-glow"/>}/>
                    <button type="button" onClick={() => {
                    setMenuOpen(false);
                    setTestOpen(true);
                }} aria-label="Open test mode" className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-gold/50 bg-gold/10 text-xs font-bold tracking-wider text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98]">
                      <FlaskConical className="size-3.5"/> TEST MODE
                    </button>
                    <p className="px-1 text-[10px] leading-snug text-muted-foreground">
                      Animation follows your device setting until you change it here. Sound controls stay separate.
                    </p>
                  </section>)}

                {menuTab === "fair" && (<section role="tabpanel" id="menu-panel-fair" aria-labelledby="menu-tab-fair" className="space-y-2">
                    <div className="panel-surface rounded-lg p-2">
                      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold tracking-[0.16em] text-gold">
                        <ShieldCheck className="size-3.5"/> THIS ROUND
                      </div>
                      <dl className="grid grid-cols-2 gap-1 text-[10px]">
                        <div className="rounded-md bg-secondary/35 p-1.5">
                          <dt className="font-bold tracking-[0.12em] text-muted-foreground">HOUSE EDGE</dt>
                          <dd className="font-bold tabular-nums text-foreground">{(HOUSE_EDGE * 100).toFixed(0)}%</dd>
                        </div>
                        <div className="rounded-md bg-secondary/35 p-1.5">
                          <dt className="font-bold tracking-[0.12em] text-muted-foreground">LOCAL ROUND SEED</dt>
                          <dd className="font-bold tabular-nums text-foreground">{game.roundSeed}</dd>
                        </div>
                      </dl>
                      <div className="mt-1.5 rounded-md bg-secondary/35 p-1.5">
                        <div className="text-[9px] font-bold tracking-[0.14em] text-muted-foreground">
                          DEMO HASH OF THIS ROUND
                        </div>
                        <code className="break-all text-[10px] leading-snug text-foreground/85">{game.fairHash}</code>
                        <div className="mt-1 text-[9px] font-bold tracking-[0.12em] text-pump-glow">
                          Demo hash: {game.fairHash}
                        </div>
                      </div>
                    </div>

                    <div className="panel-surface rounded-lg p-2">
                      <div className="mb-1 text-[10px] font-bold tracking-[0.16em] text-gold">
                        NEXT ROUND DEMO HASH
                      </div>
                      <div className="rounded-md bg-secondary/35 p-1.5">
                        <div className="text-[9px] font-bold tracking-[0.14em] text-muted-foreground">
                          LOCAL HASH (NOT A CRYPTOGRAPHIC COMMITMENT)
                        </div>
                        <code className="break-all text-[10px] leading-snug text-foreground/85">
                          {game.pendingHash}
                        </code>
                      </div>
                      <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
                        This local demo exposes future seeds in browser state. The displayed hash is not a cryptographic commitment and is not proof of production fairness.
                      </p>
                    </div>

                    <div className="panel-surface rounded-lg p-2">
                      <div className="mb-1 text-[10px] font-bold tracking-[0.16em] text-gold">
                        VERIFY / LOCK A SEED
                      </div>
                      <div className="flex gap-1.5">
                        <label className="min-w-0 flex-1 text-[9px] font-bold tracking-[0.12em] text-muted-foreground">
                          SEED
                          <input value={seedInput} onChange={(e) => setSeedInput(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="mt-0.5 min-h-11 w-full rounded-lg border border-border bg-secondary/50 px-2 text-xs font-bold tabular-nums text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"/>
                        </label>
                        <button type="button" onClick={() => game.setFixedSeed(game.fixedSeed === null ? Number(seedInput) || 0 : null)} aria-label={game.fixedSeed === null
                    ? "Lock the live game to this seed"
                    : "Unlock the live game seed"} className={`mt-[1.15rem] min-h-11 min-w-[7rem] rounded-lg border px-2 text-[10px] font-bold tracking-wider focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98] ${game.fixedSeed === null
                    ? "border-border bg-secondary text-foreground"
                    : "border-gold/60 bg-gold/15 text-gold"}`}>
                          {game.fixedSeed === null ? "LOCK SEED" : `SEED ${game.fixedSeed}`}
                        </button>
                      </div>
                      <div className="mt-1.5 rounded-md bg-secondary/35 p-1.5">
                        <div className="text-[9px] font-bold tracking-[0.14em] text-muted-foreground">
                          HASH OF THE SEED ABOVE
                        </div>
                        <code className="break-all text-[10px] leading-snug text-foreground/85">
                          {hashSeed(Number(seedInput) || 0)}
                        </code>
                      </div>
                    </div>

                    <div className="panel-surface rounded-lg p-2">
                      <div className="mb-1 text-[10px] font-bold tracking-[0.16em] text-gold">
                        DEMO FAIRNESS METHOD
                      </div>
                      <ol className="space-y-1.5 text-[10px] leading-snug text-foreground/85">
                        <li>
                          <b>1.</b> The demo generates a seed and displays a hash. The seed is accessible to the local browser; this is not a secure commitment.
                        </li>
                        <li>
                          <b>2.</b> The whole round — price path, active side, peak and burn point — is
                          derived from that one seed. Nothing reacts to your bet.
                        </li>
                        <li>
                          <b>3.</b> The demo hash can be recomputed for comparison. A matching value alone does not prove the round was untouched.
                        </li>
                        <li>
                          <b>4.</b> Type any seed in VERIFY to see its hash, or lock it to replay that
                          exact round yourself.
                        </li>
                        <li>
                          <b>5.</b> The configured target house edge is {(HOUSE_EDGE * 100).toFixed(0)}%. The intended formula is
                          P(reach m×) = {(1 - HOUSE_EDGE).toFixed(2)}/m.
                        </li>
                      </ol>
                    </div>
                  </section>)}

                {menuTab === "rules" && (<section role="tabpanel" id="menu-panel-rules" aria-labelledby="menu-tab-rules">
                    <div className="space-y-2">
                      <div className="panel-surface rounded-lg p-2">
                        <h3 className="mb-1 text-[10px] font-bold tracking-[0.16em] text-gold">
                          HOW A ROUND WORKS
                        </h3>
                        <ol className="space-y-1.5 text-[11px] leading-snug text-foreground/85">
                          <li>
                            <b className="text-pump-glow">1. Betting (6s).</b> Set your stake and pick
                            one side — DUMP or PUMP. One side per round; the other locks once you bet.
                          </li>
                          <li>
                            <b className="text-gold">2. Leak (optional).</b> Before the round starts you
                            can buy one insider tip: $5 calls a move beyond 1.5x (true 40% of the time)
                            or $10 beyond 2.0x (true 30%).
                          </li>
                          <li>
                            <b className="text-pump-glow">3. Running.</b> The price oscillates around the
                            pivot. Above the pivot the round is PUMP; below it the round is DUMP. The
                            multiplier is 1 + the distance from the pivot.
                          </li>
                          <li>
                            <b className="text-dump-glow">4. Burn.</b> At a seeded random moment the
                            market breaks and the round ends immediately.
                          </li>
                        </ol>
                      </div>

                      <div className="panel-surface rounded-lg p-2">
                        <h3 className="mb-1 text-[10px] font-bold tracking-[0.16em] text-gold">
                          WINNERS &amp; LOSERS
                        </h3>
                        <ul className="space-y-1.5 text-[11px] leading-snug text-foreground/85">
                          <li>
                            <b className="text-pump-glow">Cash out in time = win.</b> Press CASH OUT
                            while your side is the active side and you are paid at the multiplier shown
                            at that instant.
                          </li>
                          <li>
                            <b className="text-dump-glow">Still in at the burn = loss.</b> Any stake not
                            cashed out when the round breaks is lost in full.
                          </li>
                          <li>
                            If your side is not active, cash-out is unavailable in this implementation.
                          </li>
                          <li>
                            AUTO CASHOUT is optional. When on, your bet is cashed out automatically the
                            moment the multiplier touches your target.
                          </li>
                          <li>Cancelling during the betting phase refunds the stake in full.</li>
                        </ul>
                      </div>

                      <div className="panel-surface rounded-lg p-2">
                        <h3 className="mb-1 text-[10px] font-bold tracking-[0.16em] text-gold">
                          PAYOUTS
                        </h3>
                        <ul className="space-y-1.5 text-[11px] leading-snug text-foreground/85">
                          <li>
                            Payout = stake × cash-out multiplier, capped at 50,000 USD per individual bet (including the stake). Net = payout − stake − any leak spend.
                          </li>
                          <li>
                            Example: $25 cashed out at 2.40x pays $60.00, a net of +$35.00 before leak
                            costs.
                          </li>
                          <li>
                            Configured round-generator target house edge: {(HOUSE_EDGE * 100).toFixed(0)}%. Intended reach probability: {(1 - HOUSE_EDGE).toFixed(2)}/m; the payout cap may reduce actual RTP, which has not been independently verified.
                          </li>
                          <li>Maximum multiplier is {MAX_MULTIPLIER}x. Leak purchases are never refunded.</li>
                          <li>Balance and TOTAL BET update the instant a round settles.</li>
                        </ul>
                      </div>

                      <p className="rounded-lg border border-border p-2 text-[10px] text-muted-foreground">
                        Demo game. Play money only — no real wagering.
                      </p>
                    </div>
                  </section>)}
              </div>

              <div className="mt-2 border-t border-border pt-2">
                <button type="button" onClick={() => setMenuOpen(false)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-secondary text-xs font-bold tracking-wider text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98]">
                  <ArrowLeft className="size-4"/> BACK TO GAME
                </button>
              </div>
            </div>
          </div>)}

        {testOpen && (<div role="dialog" aria-modal="true" aria-label="Test mode" className="fixed inset-0 z-50 flex flex-col bg-background/95 p-3 backdrop-blur-sm">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 font-display text-lg text-gold">
                <FlaskConical className="size-4"/> TEST MODE
              </h2>
              <button type="button" aria-label="Close test mode" title="Close test mode" onClick={() => setTestOpen(false)} className="grid size-11 place-items-center rounded-md bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <X className="size-4"/>
              </button>
            </div>

            <div className="flex gap-1.5">
              <label className="min-w-0 flex-1 text-[9px] font-bold tracking-[0.12em] text-muted-foreground">
                SEED
                <input value={seedInput} onChange={(e) => setSeedInput(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="mt-0.5 min-h-11 w-full rounded-lg border border-border bg-secondary/50 px-2 text-xs font-bold tabular-nums text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"/>
              </label>
              <label className="min-w-0 flex-1 text-[9px] font-bold tracking-[0.12em] text-muted-foreground">
                ROUNDS
                <input value={roundsInput} onChange={(e) => setRoundsInput(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="mt-0.5 min-h-11 w-full rounded-lg border border-border bg-secondary/50 px-2 text-xs font-bold tabular-nums text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"/>
              </label>
            </div>

            <div className="mt-1.5 flex gap-1.5">
              <button type="button" onClick={() => setSim(simulateRounds(Number(seedInput) || 0, Math.min(Number(roundsInput) || 0, 200000), {
                stake: game.pump.amount,
                cashout: game.pump.autoCashout,
            }))} aria-label="Run simulation with this seed" className="min-h-11 flex-1 rounded-lg border border-pump/60 bg-pump/15 text-xs font-bold tracking-wider text-pump-glow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                RUN {Math.min(Number(roundsInput) || 0, 200000).toLocaleString("en-US")} ROUNDS
              </button>
              <button type="button" onClick={() => game.setFixedSeed(game.fixedSeed === null ? Number(seedInput) || 0 : null)} aria-label={game.fixedSeed === null
                ? "Lock the live game to this seed"
                : "Unlock the live game seed"} className={`min-h-11 flex-1 rounded-lg border text-xs font-bold tracking-wider focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${game.fixedSeed === null
                ? "border-border bg-secondary text-foreground"
                : "border-gold/60 bg-gold/15 text-gold"}`}>
                {game.fixedSeed === null ? "LOCK LIVE SEED" : `LIVE SEED ${game.fixedSeed}`}
              </button>
            </div>

            <p className="mt-1.5 text-[10px] text-muted-foreground">
              Same seed + same round count always reproduces identical scenario picks, hinted sides
              and outcomes. Locking the live seed makes the played rounds and their leak rolls
              reproducible too (round seed {game.pendingSeed}).
            </p>

            {sim && (<div className="no-scrollbar mt-2 flex-1 overflow-y-auto">
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <Stat label="ROUNDS" value={sim.rounds.toLocaleString("en-US")}/>
                  <Stat label="PUMP SHARE" value={`${sim.pumpShare.toFixed(2)}%`}/>
                  <Stat label="AVG MULT" value={`${sim.avgMultiplier.toFixed(2)}x`}/>
                  <Stat label="NET" value={`${sim.net < 0 ? "-" : "+"}$${Math.abs(sim.net).toFixed(0)}`}/>
                </div>
                <table className="mt-2 w-full text-[9px] tabular-nums">
                  <caption className="pb-1 text-left text-[9px] font-bold tracking-[0.14em] text-muted-foreground">
                    STATED VS OBSERVED ACCURACY
                  </caption>
                  <thead className="text-muted-foreground">
                    <tr>
                      <th className="text-left font-bold">TIER</th>
                      <th className="text-right font-bold">N</th>
                      <th className="text-right font-bold">STATED</th>
                      <th className="text-right font-bold">OBSERVED</th>
                      <th className="text-right font-bold">NET</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sim.tiers.map((t) => (<tr key={t.tier} className="border-t border-border">
                        <td className="py-0.5 text-gold">{t.tier}</td>
                        <td className="text-right">{t.rounds}</td>
                        <td className="text-right">{t.statedAccuracy.toFixed(2)}%</td>
                        <td className="text-right">{t.observedAccuracy.toFixed(2)}%</td>
                        <td className={`text-right ${t.net < 0 ? "text-dump-glow" : "text-pump-glow"}`}>
                          ${t.net.toFixed(0)}
                        </td>
                      </tr>))}
                  </tbody>
                </table>
                <h3 className="mt-2 text-[9px] font-bold tracking-[0.14em] text-muted-foreground">
                  FIRST ROUNDS (REPRODUCIBLE)
                </h3>
                <ul className="mt-1 space-y-0.5 text-[9px]">
                  {sim.sample.map((r) => (<li key={r.index} className="flex gap-1 border-b border-border/50 pb-0.5">
                      <span className="w-4 shrink-0 text-muted-foreground">{r.index}</span>
                      <span className="min-w-0 flex-1 truncate">
                        <span className="text-gold">{r.tier}</span> · {r.scenario} ·{" "}
                        {r.hintedSide.toUpperCase()} {r.accuracy}%
                      </span>
                      <span className={`shrink-0 ${r.hintCorrect ? "text-pump-glow" : "text-dump-glow"}`}>
                        {r.outcomeSide.toUpperCase()} {r.outcomeMultiplier.toFixed(2)}x
                      </span>
                    </li>))}
                </ul>
              </div>)}
          </div>)}
      </div>
    </main>);
}
function MenuTabButton({ tab, active, onSelect, icon, label, }) {
    return (<button type="button" role="tab" id={`menu-tab-${tab}`} aria-selected={active} aria-controls={`menu-panel-${tab}`} onClick={() => onSelect(tab)} className={`flex min-h-10 items-center justify-center gap-1 rounded-lg border px-1 text-[10px] font-bold tracking-[0.12em] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${active ? "border-gold/60 bg-gold/10 text-gold" : "border-border bg-secondary/40 text-muted-foreground"}`}>
      {icon}
      <span className="truncate">{label}</span>
    </button>);
}
function MenuSwitch({ label, description, checked, onToggle, icon, }) {
    return (<div className="panel-surface flex items-center gap-2 rounded-lg p-2">
      <div className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary/50">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold tracking-[0.14em] text-foreground">{label}</div>
        <p className="text-[10px] leading-snug text-muted-foreground">{description}</p>
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-label={`${label} ${checked ? "on" : "off"}`} onClick={onToggle} className={`h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-95 ${checked ? "bg-pump" : "bg-secondary"}`}>
        <span className={`block size-6 rounded-full bg-foreground transition-transform ${checked ? "translate-x-5" : "translate-x-0"}`}/>
      </button>
    </div>);
}
function Stat({ label, value }) {
    return (<div className="panel-surface rounded-lg px-2 py-1">
      <div className="text-[8px] font-bold tracking-[0.14em] text-muted-foreground">{label}</div>
      <div className="text-xs font-bold tabular-nums text-foreground">{value}</div>
    </div>);
}
function DrawerItem({ icon, label, onClick, }) {
    return (<button type="button" onClick={onClick} className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-border bg-secondary/60 px-3 text-xs font-bold tracking-[0.12em] text-foreground transition-colors hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.99]">
      {icon}
      {label}
    </button>);
}
function DrawerSwitch({ icon, label, checked, onToggle, }) {
    const id = useId();
    return (<div className="flex min-h-10 w-full items-center justify-between gap-3 rounded-lg px-2 py-1 text-foreground transition-colors hover:bg-secondary/40 focus-within:bg-secondary/40">
      <div className="flex items-center gap-2.5">
        <span className="text-muted-foreground">{icon}</span>
        <span className="text-xs font-semibold">{label}</span>
      </div>
      <button id={id} type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onToggle} className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-95 ${checked ? "bg-pump" : "bg-muted/60"}`}>
        <span className={`inline-block size-4 rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-[1.15rem]" : "translate-x-0.5"}`}/>
      </button>
    </div>);
}
function DrawerLink({ icon, label, onClick, }) {
    return (<button type="button" onClick={onClick} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-foreground transition-colors hover:bg-secondary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.99]">
      <div className="flex items-center gap-2.5">
        <span className="text-muted-foreground">{icon}</span>
        <span className="text-xs font-semibold">{label}</span>
      </div>
      <ChevronRight className="size-4 text-muted-foreground"/>
    </button>);
}
