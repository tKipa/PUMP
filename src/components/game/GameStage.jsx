import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Newspaper, Volume2, VolumeX } from "lucide-react";
import { BETTING_MS, multiplierFrom, sideOf } from "@/lib/pump-engine";
import { CHART_W as W, CHART_H as H, CHART_PIVOT_Y as PIVOT_Y, projectLiveChart, liveChartPath } from "@/lib/live-chart";
// Direction is presentation only: payouts and auto-cash-out use the original
// positive multiplier (1 + abs(value)). At the zero pivot, PUMP is +1.00x;
// immediately below the pivot, DUMP is displayed as -1.00x or lower.
function directionalMultiplier(multiplier, side) {
    return `${side === "dump" ? "−" : ""}${multiplier.toFixed(2)}`;
}
export function GameStage({ phase, points, multiplier, activeSide, countdown, hint, showHint, reduceMotion = false, showChart = true, muted = false, onToggleMute, tools, }) {
    const up = activeSide === "pump";
    const displayedMultiplier = directionalMultiplier(multiplier, activeSide);
    const projected = useMemo(() => showChart ? projectLiveChart(points) : [], [points, showChart]);
    const path = useMemo(() => liveChartPath(projected), [projected]);
    const latest = projected[projected.length - 1];
    const chartInstructionsId = useId();
    const [selectedPoint, setSelectedPoint] = useState(null);
    const [liveAnnouncement, setLiveAnnouncement] = useState("");
    const lastAnnouncementRef = useRef(0);
    const bettingProgress = Math.max(0, Math.min(100, ((BETTING_MS - countdown) / BETTING_MS) * 100));
    useEffect(() => {
        const now = Date.now();
        if (now - lastAnnouncementRef.current < 750 && phase === "running")
            return;
        lastAnnouncementRef.current = now;
        setLiveAnnouncement(phase === "betting"
            ? "Preparing next round."
            : phase === "crashed"
                ? `Round crashed at ${displayedMultiplier} times.`
                : `${activeSide === null ? "At the pivot" : up ? "Pump, above zero" : "Dump, below zero"}, ${displayedMultiplier} times.`);
    }, [activeSide, countdown, displayedMultiplier, phase]);
    useEffect(() => {
        if (selectedPoint !== null && selectedPoint >= projected.length) {
            setSelectedPoint(projected.length > 0 ? projected.length - 1 : null);
        }
    }, [projected.length, selectedPoint]);
    useEffect(() => {
        if (phase === "betting" || !showChart)
            setSelectedPoint(null);
    }, [phase, showChart]);
    const selected = selectedPoint === null ? null : projected[selectedPoint];
    const selectedSource = selected?.source;
    return (<section className="pump-market" data-chart={showChart} aria-label="Market round">
      <div className="pump-market-top">
        <div className="pump-market-label"><span className="pump-market-dot"/> MARKET / LIVE DEMO</div>
        <div className="pump-market-audio">
        {onToggleMute && (<button type="button" onClick={onToggleMute} aria-label={muted ? "Turn sound effects on" : "Turn sound effects off"} aria-pressed={!muted} className="pump-icon-button">
            {muted ? <VolumeX className="size-4"/> : <Volume2 className="size-4"/>}
          </button>)}
        </div>
      </div>
      <div className="pump-market-center" data-phase={phase} data-side={activeSide}>
        {phase !== "running" && <div className="pump-market-state">{phase === "betting" ? "NEXT ROUND IN" : "ROUND CRASHED"}</div>}
        <div className="pump-market-number tabular-nums">{phase === "betting" ? `${(Math.max(0, countdown) / 1000).toFixed(1)}s` : `${displayedMultiplier}×`}</div>
        {phase === "betting" ? (<div className="pump-market-progress" role="progressbar" aria-label="Preparing next round" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(bettingProgress)}><div style={{ width: `${bettingProgress}%` }}/></div>) : phase === "crashed" ? <div className="pump-market-sub">Round complete</div> : null}
      </div>
          {showChart && <div className="pump-market-chart relative min-h-0 flex-1 w-full outline-none focus-visible:ring-2 focus-visible:ring-ring" role="group" tabIndex={0} aria-label={`Live round chart. Current zone ${activeSide === null ? "pivot" : up ? "PUMP, above zero" : "DUMP, below zero"}. Multiplier ${displayedMultiplier} times.`} aria-describedby={chartInstructionsId} onFocus={() => setSelectedPoint((current) => projected.length ? current ?? projected.length - 1 : null)} onBlur={() => setSelectedPoint(null)} onKeyDown={(event) => {
                if (projected.length === 0)
                    return;
                if (event.key === "ArrowLeft") {
                    event.preventDefault();
                    setSelectedPoint((current) => Math.max(0, (current ?? projected.length - 1) - 1));
                }
                else if (event.key === "ArrowRight") {
                    event.preventDefault();
                    setSelectedPoint((current) => Math.min(projected.length - 1, (current ?? 0) + 1));
                }
                else if (event.key === "Home") {
                    event.preventDefault();
                    setSelectedPoint(0);
                }
                else if (event.key === "End") {
                    event.preventDefault();
                    setSelectedPoint(projected.length - 1);
                }
            }}>
            <span id={chartInstructionsId} className="sr-only">
              Use Left and Right Arrow keys to inspect chart points. Press Home or End for the first or latest point.
            </span>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
            {[0.25, 0.75].map((fraction) => <line key={fraction} x1={0} y1={H * fraction} x2={W} y2={H * fraction} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke"/>)}
            {[0.125, 0.3125, 0.5, 0.6875, 0.875].map((fraction) => <line key={fraction} x1={W * fraction} y1={0} x2={W * fraction} y2={H} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke"/>)}
            <line x1="0" y1={PIVOT_Y} x2={W} y2={PIVOT_Y} stroke="var(--muted-foreground)" strokeOpacity="0.65" strokeWidth="2" strokeDasharray="5 6" vectorEffect="non-scaling-stroke"/>
            {path && (<path d={path} fill="none" stroke={up ? "var(--pump-glow)" : "var(--dump-glow)"} strokeWidth="2.2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" className="pump-live-trajectory"/>)}
            </svg>
            {latest && phase !== "betting" && (<span className="pump-market-tip" aria-hidden="true" style={{ left: `${latest.x / W * 100}%`, top: `${latest.y / H * 100}%`, background: up ? "var(--pump-glow)" : "var(--dump-glow)" }}/>)}
            <span className="pump-market-zone pump-market-zone-up" aria-hidden="true">
              ▲ PUMP
            </span>
            <span className="pump-market-zone pump-market-zone-down" aria-hidden="true">
              ▼ DUMP
            </span>
            <span className="pump-market-pivot">
              PIVOT
            </span>
            {selected && selectedSource && (<span className="absolute z-10 -translate-x-1/2 -translate-y-full rounded border border-border bg-popover px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-popover-foreground shadow-md" style={{ left: `${(selected.x / W) * 100}%`, top: `${Math.max(18, (selected.y / H) * 100)}%` }}>
                {selectedSource.v >= 0 ? "▲ PUMP" : "▼ DUMP"} · {directionalMultiplier(multiplierFrom(selectedSource.v), sideOf(selectedSource.v))}×
              </span>)}
          </div>}
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            {liveAnnouncement}
          </span>

      {/* Insider leak: its original data and controls remain available. */}
      {showHint && hint && (<aside aria-label="Insider leak scenario" className="pump-market-leak">
          <LeakCard hint={hint} reduceMotion={reduceMotion}/>
        </aside>)}
      {tools}
    </section>);
}
function LeakCard({ hint, reduceMotion, }) {
    const [open, setOpen] = useState(true);
    useEffect(() => setOpen(true), [hint.name, hint.text]);
    return (<div className="rounded-lg border border-gold/50 bg-background px-2 py-1.5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? "Fold insider leak scenario" : "Unfold insider leak scenario"} title={open ? "Fold leak" : "Unfold leak"} className="flex w-full items-center gap-1 text-left text-[10px] font-bold tracking-[0.14em] text-gold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-gold">
        <Newspaper className="size-2.5 shrink-0"/>
        <span className="shrink-0">INSIDER LEAK</span>
        {hint.name && <span className="truncate opacity-80">· {hint.name}</span>}
        <span className={`shrink-0 rounded px-1 py-px text-[10px] font-bold ${hint.side === "pump" ? "bg-pump/25 text-pump-glow" : "bg-dump/25 text-dump-glow"}`}>
          {hint.side.toUpperCase()} {hint.confidence}%
        </span>
        {open ? (<ChevronUp className="ml-auto size-3 shrink-0"/>) : (<ChevronDown className="ml-auto size-3 shrink-0"/>)}
      </button>

      <div className={`grid ${reduceMotion ? "" : "transition-[grid-template-rows,opacity] duration-300 ease-out"} ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="overflow-hidden">
          <p className="mt-0.5 text-[10px] leading-tight text-foreground/90">{hint.text}</p>
          <span className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[9px] font-bold ${hint.side === "pump" ? "bg-pump/25 text-pump-glow" : "bg-dump/25 text-dump-glow"}`}>
            SUGGESTS {hint.side.toUpperCase()} · {hint.confidence}% ACCURATE
          </span>
        </div>
      </div>
    </div>);
}
