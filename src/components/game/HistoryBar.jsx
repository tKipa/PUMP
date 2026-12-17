import { useLayoutEffect, useRef, useState } from "react";
import { History as HistoryIcon, Menu, TrendingDown, TrendingUp, X, } from "lucide-react";
import { useId } from "react";
export function RoundPreview({ round, compact }) {
    const up = round.side === "pump";
    const color = up ? "var(--pump-glow)" : "var(--dump-glow)";
    const data = (round.curve.length > 1 ? round.curve : [{ t: 0, v: 0 }, { t: 1, v: 0 }]).map((p) => ({ t: p.t, v: p.v, m: 1 + p.v }));
    // signed multiplier: 1 + v (so a dip below the open reads under 1.00x)
    const peak = data.reduce((a, b) => (b.v > a.v ? b : a), data[0]);
    const low = data.reduce((a, b) => (b.v < a.v ? b : a), data[0]);
    const burn = data[data.length - 1];
    const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const W = 300, H = 132, pad = 12;
    const min = Math.min(0, low.v), max = Math.max(0, peak.v);
    const span = Math.max(0.01, max - min);
    const x = (t) => pad + (t - data[0].t) / Math.max(1, burn.t - data[0].t) * (W - 2 * pad);
    const y = (v) => pad + (max - v) / span * (H - 2 * pad);
    const line = data.map((point, i) => `${i ? "L" : "M"}${x(point.t).toFixed(2)},${y(point.v).toFixed(2)}`).join(" ");
    const area = `${line} L${x(burn.t)},${y(0)} L${x(data[0].t)},${y(0)} Z`;
    return (<div className={compact ? "space-y-1" : "space-y-2"}>
      <div className="flex items-baseline justify-between">
        <span className={`font-semibold tracking-[0.16em] text-muted-foreground ${compact ? "text-[9px]" : "text-[10px]"}`}>
          ROUND TRAJECTORY
        </span>
        <span className={`font-bold tabular-nums ${up ? "text-pump-glow" : "text-dump-glow"} ${compact ? "text-[10px]" : "text-sm"}`}>
          {round.multiplier.toFixed(2)}x
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Recorded round trajectory, with peak, minimum and burn markers">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".33"/><stop offset="100%" stopColor={color} stopOpacity=".08"/></linearGradient></defs>
        <line x1={pad} x2={W - pad} y1={y(0)} y2={y(0)} stroke="var(--muted-foreground)" strokeOpacity=".6" strokeDasharray="4 4"/>
        <path d={area} fill={`url(#${id})`}/><path d={line} fill="none" stroke={color} strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round"/>
        {[{ p: peak, c: "var(--pump-glow)" }, { p: low, c: "var(--dump-glow)" }, { p: burn, c: "var(--destructive)" }].map(({ p, c }, i) => <circle key={i} cx={x(p.t)} cy={y(p.v)} r={i === 2 ? 4 : 3} fill={c} stroke="var(--card)" strokeWidth="1.5"/>)}
      </svg>

      <div className={`grid grid-cols-4 tabular-nums ${compact ? "gap-0.5 text-[9px]" : "gap-1 text-[11px]"}`}>
        <div className={`rounded-md bg-muted/30 ${compact ? "px-1 py-0.5" : "px-1.5 py-1"}`}>
          <div className="text-muted-foreground">SIDE</div>
          <div className={up ? "font-bold text-pump-glow" : "font-bold text-dump-glow"}>
            {up ? "PUMP" : "DUMP"}
          </div>
        </div>
        <div className={`rounded-md bg-muted/30 ${compact ? "px-1 py-0.5" : "px-1.5 py-1"}`}>
          <div className="text-muted-foreground">PEAK</div>
          <div className="font-bold text-pump-glow">{(1 + peak.v).toFixed(2)}x</div>
        </div>
        <div className={`rounded-md bg-muted/30 ${compact ? "px-1 py-0.5" : "px-1.5 py-1"}`}>
          <div className="text-muted-foreground">MIN</div>
          <div className="font-bold text-dump-glow">{(1 + low.v).toFixed(2)}x</div>
        </div>
        <div className={`rounded-md bg-muted/30 ${compact ? "px-1 py-0.5" : "px-1.5 py-1"}`}>
          <div className="text-muted-foreground">BURN</div>
          <div className="font-bold text-destructive">{(1 + burn.v).toFixed(2)}x</div>
        </div>
      </div>
      <div className={`text-muted-foreground ${compact ? "px-0.5 text-[9px]" : "px-0.5 text-[9px]"}`}>
        LENGTH {(round.durationMs / 1000).toFixed(1)}s · burn = where the round ended
      </div>
    </div>);
}
function fmtTime(ms) {
    return new Date(ms).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });
}
const GRID_COLS = 3;
export function HistoryBar({ history, openAll, onOpenAllChange, balance, menuOpen, onMenuToggle, onRoundSelect, selectedRound, onCloseTrajectory, }) {
    history = history.slice(0, 20);
    const selectedRoundId = selectedRound?.id;
    const historyRef = useRef(null);
    const [anchor, setAnchor] = useState(null);
    const [allOpenState, setAllOpenState] = useState(false);
    const allOpen = openAll ?? allOpenState;
    const setAllOpen = (next) => {
        const value = typeof next === "function" ? next(allOpen) : next;
        setAllOpenState(value);
        onOpenAllChange?.(value);
    };
    const scroller = useRef(null);
    const gridRef = useRef(null);
    const gridScrollTop = useRef(0);
    const lastFocusedId = useRef(null);
    const openTrajectory = (round) => {
        if (gridRef.current)
            gridScrollTop.current = gridRef.current.scrollTop;
        setAllOpen(false);
        onRoundSelect(round);
    };
    // Attach the popover to the actual history chip, including after a grid selection.
    useLayoutEffect(() => {
        const el = scroller.current, root = historyRef.current;
        if (selectedRoundId === undefined || !el || !root) {
            setAnchor(null);
            return;
        }
        const chip = el.querySelector(`[data-round-id="${selectedRoundId}"]`);
        if (!chip) {
            setAnchor(null);
            return;
        }
        const r = chip.getBoundingClientRect(), viewport = el.getBoundingClientRect();
        if (r.left < viewport.left)
            el.scrollLeft -= viewport.left - r.left;
        else if (r.right > viewport.right)
            el.scrollLeft += r.right - viewport.right;
    }, [selectedRoundId, allOpen]);
    useLayoutEffect(() => {
        const el = scroller.current, root = historyRef.current;
        if (selectedRoundId === undefined || !el || !root || allOpen) {
            setAnchor(null);
            return;
        }
        const update = () => {
            const chip = el.querySelector(`[data-round-id="${selectedRoundId}"]`);
            if (!chip) {
                setAnchor(null);
                return;
            }
            const r = chip.getBoundingClientRect(), viewport = el.getBoundingClientRect(), bounds = root.getBoundingClientRect();
            if (r.right <= viewport.left || r.left >= viewport.right) {
                setAnchor(null);
                return;
            }
            const center = (Math.max(r.left, viewport.left) + Math.min(r.right, viewport.right)) / 2 - bounds.left;
            const width = Math.min(248, bounds.width - 16);
            const left = Math.max(8, Math.min(bounds.width - width - 8, center - width / 2));
            const next = { left, top: r.bottom - bounds.top + 7, pointer: Math.max(10, Math.min(width - 10, center - left)), width };
            setAnchor(old => old && Object.keys(next).every(k => Math.abs(old[k] - next[k]) < .5) ? old : next);
        };
        update();
        el.addEventListener("scroll", update, { passive: true });
        window.addEventListener("resize", update);
        const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
        observer?.observe(root);
        observer?.observe(el);
        return () => { el.removeEventListener("scroll", update); window.removeEventListener("resize", update); observer?.disconnect(); };
    }, [selectedRoundId, allOpen, history[0]?.id]);
    // vertical wheel scrolls the bar horizontally (desktop)
    const onWheel = (e) => {
        const el = scroller.current;
        if (!el)
            return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            el.scrollLeft += e.deltaY;
        }
    };
    // restore scroll position (and focus) whenever the panel is reopened
    useLayoutEffect(() => {
        if (!allOpen)
            return;
        const el = gridRef.current;
        if (!el)
            return;
        el.scrollTop = gridScrollTop.current;
        const target = (lastFocusedId.current !== null &&
            el.querySelector(`[data-round-id="${lastFocusedId.current}"]`)) ||
            el.querySelector("[data-round-id]");
        target?.focus({ preventScroll: true });
    }, [allOpen]);
    const closePanel = () => {
        if (gridRef.current)
            gridScrollTop.current = gridRef.current.scrollTop;
        setAllOpen(false);
    };
    // arrow / home / end navigation between grid cells
    const onGridKeyDown = (e) => {
        if (e.key === "Escape") {
            e.preventDefault();
            closePanel();
            return;
        }
        const el = gridRef.current;
        if (!el)
            return;
        const cells = Array.from(el.querySelectorAll("[data-round-id]"));
        const idx = cells.indexOf(document.activeElement);
        if (idx === -1)
            return;
        let next = idx;
        if (e.key === "ArrowRight")
            next = idx + 1;
        else if (e.key === "ArrowLeft")
            next = idx - 1;
        else if (e.key === "ArrowDown")
            next = idx + GRID_COLS;
        else if (e.key === "ArrowUp")
            next = idx - GRID_COLS;
        else if (e.key === "Home")
            next = 0;
        else if (e.key === "End")
            next = cells.length - 1;
        else
            return;
        e.preventDefault();
        const cell = cells[Math.max(0, Math.min(cells.length - 1, next))];
        if (!cell)
            return;
        cell.focus();
        cell.scrollIntoView({ block: "nearest" });
        lastFocusedId.current = Number(cell.dataset["roundId"]);
    };
    const chipButton = (r, up, onTap) => (<button type="button" aria-label={`Round ${r.multiplier.toFixed(2)}x ${up ? "pump" : "dump"} — show trajectory`} onClick={onTap} data-round-id={r.id} aria-pressed={selectedRoundId === r.id} aria-expanded={selectedRoundId === r.id && !!anchor} className={`pump-history-chip animate-ticker-in flex min-h-9 min-w-11 shrink-0 items-center justify-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-bold tabular-nums transition-all duration-200 hover:scale-105 hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 ${up
            ? "border-pump/40 bg-pump/15 text-pump-glow"
            : "border-dump/40 bg-dump/15 text-dump-glow"}`}>
      {r.multiplier.toFixed(2)}x
      {up ? <TrendingUp className="size-3.5"/> : <TrendingDown className="size-3.5"/>}
    </button>);
    return (<div className="pump-history" ref={historyRef}>
      <div className="pump-topbar pump-main-topbar">
        <div className="flex min-w-0 items-center gap-1 order-2">
          <span className="truncate text-[10px] font-semibold tracking-[0.18em] text-muted-foreground">
            HISTORY
          </span>
          <button type="button" aria-label="Show last 20 rounds" onClick={() => setAllOpen((v) => !v)} className="pump-history-toggle flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95">
            <HistoryIcon className="size-3.5"/>
          </button>
        </div>
        <h1 className="pump-brand">PUMP<span>.</span></h1>
        <div className="flex shrink-0 items-center gap-1.5 order-3">
          <div className="text-right">
            <div className="text-[7px] font-bold tracking-[0.12em] text-muted-foreground">DEMO BALANCE</div>
            <div className="text-sm font-bold leading-none tabular-nums text-gold">
              ₾{balance.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <button type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={onMenuToggle} className="pump-menu-toggle grid size-11 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95">
            {menuOpen ? <X className="size-4"/> : <Menu className="size-4"/>}
          </button>
        </div>
      </div>
      <div ref={scroller} onWheel={onWheel} className="pump-history-scroll flex touch-pan-x gap-1.5 overflow-x-auto overscroll-x-contain scroll-smooth pb-1 [-webkit-overflow-scrolling:touch] [scrollbar-color:hsl(0_0%_35%)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:h-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-muted/60 [&::-webkit-scrollbar-track]:bg-transparent">
        {history.length === 0 && (<span className="pump-history-empty px-1 py-1.5 text-[11px] text-muted-foreground">
            Waiting for first round…
          </span>)}
        {history.map((r) => (<span key={r.id} className="shrink-0">
            {chipButton(r, r.side === "pump", () => openTrajectory(r))}
          </span>))}
      </div>

      {selectedRound && anchor && !allOpen && (<div role="dialog" aria-label="Selected round trajectory" className="pump-anchored-trajectory" style={{ left: anchor.left, top: anchor.top, width: anchor.width }}>
          <span aria-hidden="true" className="pump-trajectory-pointer" style={{ left: anchor.pointer }}/>
          <button type="button" className="pump-trajectory-close" aria-label="Close round trajectory" onClick={onCloseTrajectory}><X size={15}/></button>
          <RoundPreview round={selectedRound} compact/>
        </div>)}

      {/* Last 20-round grid — elongates this board inline */}
      {allOpen && (<div className="mt-1.5 animate-leak-slide-in border-t border-border/60 pt-2">
          <div className="pump-topbar">
            <span className="text-[10px] font-semibold tracking-[0.18em] text-muted-foreground">
              LAST {history.length} ROUNDS
            </span>
            <button type="button" aria-label="Collapse round history" onClick={closePanel} className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95">
              <X className="size-3.5"/>
            </button>
          </div>
          <div ref={gridRef} role="grid" aria-label={`Last ${history.length} rounds`} onKeyDown={onGridKeyDown} onScroll={(e) => {
                gridScrollTop.current = e.currentTarget.scrollTop;
            }} className="grid max-h-[42dvh] touch-pan-y grid-cols-3 gap-1.5 overflow-y-auto overscroll-contain scroll-smooth pr-1 [-webkit-overflow-scrolling:touch] [scrollbar-color:hsl(0_0%_35%)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-muted/60 [&::-webkit-scrollbar-track]:bg-transparent">
            {history.length === 0 && (<span className="col-span-full py-2 text-[11px] text-muted-foreground">
                No rounds yet.
              </span>)}
            {history.map((r) => {
                const up = r.side === "pump";
                const isSel = selectedRoundId === r.id;
                return (<button key={r.id} type="button" data-round-id={r.id} aria-label={`Round ${r.multiplier.toFixed(2)}x ${up ? "pump" : "dump"} at ${fmtTime(r.endedAt)}`} onFocus={() => {
                        lastFocusedId.current = r.id;
                    }} onClick={() => {
                        lastFocusedId.current = r.id;
                        openTrajectory(r);
                    }} className={`rounded-md border px-1.5 py-1 text-left transition-all hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 ${up ? "border-pump/40 bg-pump/10" : "border-dump/40 bg-dump/10"} ${isSel ? "ring-2 ring-ring" : ""}`}>
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-xs font-bold tabular-nums ${up ? "text-pump-glow" : "text-dump-glow"}`}>
                      {r.multiplier.toFixed(2)}x
                    </span>
                    {up ? (<TrendingUp className="size-3 shrink-0 text-pump-glow"/>) : (<TrendingDown className="size-3 shrink-0 text-dump-glow"/>)}
                  </div>
                  <div className="text-[9px] tabular-nums text-muted-foreground">
                    {fmtTime(r.endedAt)}
                  </div>
                </button>);
            })}
          </div>
          <button type="button" onClick={closePanel} className="mt-1.5 w-full rounded-md border border-border bg-muted/30 py-1.5 text-[10px] font-semibold tracking-[0.18em] text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95">
            HIDE HISTORY
          </button>
        </div>)}
    </div>);
}
