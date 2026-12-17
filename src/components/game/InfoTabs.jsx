import { useEffect, useRef, useState } from "react";
import { Eye, Trophy, Receipt, Users } from "lucide-react";
const STORE_KEY = "pump.infoTab";
const BOARDS = [
    { id: "daily", label: "DAY" },
    { id: "monthly", label: "MONTH" },
    { id: "yearly", label: "YEAR" },
];
function BetColumn({ title, side, bets, }) {
    const accent = side === "pump" ? "text-pump-glow" : "text-dump-glow";
    const badge = side === "pump" ? "bg-pump/20 text-pump-glow" : "bg-dump/20 text-dump-glow";
    return (<div className={`rounded-xl border ${side === "pump" ? "border-pump/30" : "border-dump/30"} bg-secondary/30 p-1.5`}>
      <div className="mb-1 flex items-center justify-between text-[9px] font-bold tracking-[0.12em]">
        <span className={accent}>{title}</span>
        <span className="tabular-nums text-muted-foreground">{bets.length}</span>
      </div>
      <ul className="space-y-2">
        {bets.map((b) => (<li key={b.id} className="flex items-center justify-between gap-1 text-xs">
            <span className={`truncate ${b.user === "You" ? "font-bold text-gold" : "text-foreground/70"}`}>
              {b.user}
            </span>
            <span className="flex shrink-0 items-center gap-1 tabular-nums">
              <span className="text-muted-foreground">${b.amount.toFixed(2)}</span>
              {b.cashedAt !== null && (<span className={`rounded px-1 text-[9px] font-bold ${badge}`}>
                  {b.cashedAt.toFixed(2)}x
                </span>)}
            </span>
          </li>))}
        {bets.length === 0 && (<li className="text-[10px] text-muted-foreground">No bets…</li>)}
      </ul>
    </div>);
}
const isTabId = (v) => v === "bets" || v === "leaders" || v === "breakdown";
export function InfoTabs({ liveBets, leakNotices = [], breakdown, settledRound, }) {
    const [tab, setTab] = useState("bets");
    const [board, setBoard] = useState("daily");
    const panelRef = useRef(null);
    // restore the last selected tab after hydration
    useEffect(() => {
        try {
            const saved = localStorage.getItem(STORE_KEY);
            if (isTabId(saved))
                setTab(saved);
        }
        catch {
            /* storage unavailable */
        }
    }, []);
    const selectTab = (id) => {
        setTab(id);
        try {
            localStorage.setItem(STORE_KEY, id);
        }
        catch {
            /* storage unavailable */
        }
        requestAnimationFrame(() => {
            // On phones keep the tab row visible when changing information panels.
            // On desktop the independent activity scroller stays in place.
            if (window.matchMedia("(hover: none), (pointer: coarse)").matches) {
                panelRef.current?.closest(".pump-activity")?.scrollIntoView({ behavior: "auto", block: "start" });
            }
        });
    };
    const [records, setRecords] = useState([]);
    const lastRound = useRef(null);
    useEffect(() => {
        if (!settledRound || settledRound.id === lastRound.current)
            return;
        lastRound.current = settledRound.id;
        const rows = liveBets.filter(b => b.cashedAt !== null).map(b => ({ user: b.user, multiplier: b.cashedAt, endedAt: settledRound.endedAt }));
        setRecords(old => [...rows, ...old]);
    }, [settledRound, liveBets]);
    const now = new Date();
    const cutoff = board === "daily" ? new Date(now.getFullYear(), now.getMonth(), now.getDate()) : board === "monthly" ? new Date(now.getFullYear(), now.getMonth(), 1) : new Date(now.getFullYear(), 0, 1);
    const boardRows = records.filter(r => r.endedAt >= cutoff.getTime()).sort((a, b) => b.multiplier - a.multiplier).slice(0, 20);
    const dumpBets = liveBets.filter((b) => b.side === "dump").slice(0, 20);
    const pumpBets = liveBets.filter((b) => b.side === "pump").slice(0, 20);
    const tabs = [
        { id: "bets", label: "LIVE BETS", icon: <Users className="size-3"/> },
        { id: "leaders", label: "LEADERS", icon: <Trophy className="size-3 text-gold"/> },
        { id: "breakdown", label: "TOTAL", icon: <Receipt className="size-3"/> },
    ];
    return (<section className="pump-activity">
      <div role="tablist" aria-label="Round information" className="pump-activity-tabs">
        {tabs.map((t) => (<button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} title={t.label} onClick={() => selectTab(t.id)} className={`flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl border px-1 text-[10px] font-bold tracking-normal transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${tab === t.id
                ? "border-gold/60 bg-gold/10 text-gold"
                : "border-border bg-secondary/40 text-muted-foreground"}`}>
            {t.icon}
            <span className="truncate">{t.label}</span>
          </button>))}
      </div>

      <p className="px-1 pb-1 text-xs text-muted-foreground">Other players, leaderboards and activity are simulated demo data.</p>
      <div ref={panelRef} className="pump-activity-body scroll-mt-14">
      {tab === "bets" && (<div role="tabpanel" id="panel-bets" aria-labelledby="tab-bets" aria-live="polite" className="panel-surface rounded-2xl p-3">
          <div className="mb-1 flex items-center justify-between text-[9px] font-bold tracking-[0.14em] text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="pulse size-1.5 rounded-full bg-pump" aria-hidden="true"/>
              DEMO · SIMULATED ACTIVITY
            </span>
            <span className="tabular-nums">{liveBets.length} BETS</span>
          </div>
          <ul className="mb-1.5 space-y-1">
            {leakNotices.map((n) => (<li key={n.id} className="animate-ticker-in flex items-center justify-between gap-1 rounded border border-gold/40 bg-gold/10 px-1 text-[11px] text-gold">
                <span className="flex min-w-0 items-center gap-1">
                  <Eye className="size-2.5 shrink-0"/>
                  <span className="truncate font-bold">{n.tier}</span>
                  <span className="truncate opacity-80">{n.scenario}</span>
                </span>
                <span className="shrink-0 font-bold tabular-nums">{n.accuracy}%</span>
              </li>))}
          </ul>
          <div className="grid grid-cols-2 gap-1.5">
            <BetColumn title="DUMP" side="dump" bets={dumpBets}/>
            <BetColumn title="PUMP" side="pump" bets={pumpBets}/>
          </div>
        </div>)}

      {tab === "leaders" && (<div role="tabpanel" id="panel-leaders" aria-labelledby="tab-leaders" className="panel-surface rounded-2xl p-3">
          <div role="tablist" aria-label="Leaderboard range" className="mb-1.5 flex gap-1">
            {BOARDS.map((b) => (<button key={b.id} type="button" role="tab" aria-selected={board === b.id} onClick={() => setBoard(b.id)} className={`min-h-7 flex-1 rounded-md border px-1 text-[9px] font-bold tracking-[0.1em] transition-colors ${board === b.id
                    ? "border-gold/60 bg-gold/10 text-gold"
                    : "border-border bg-secondary/40 text-muted-foreground"}`}>
                {b.label}
              </button>))}
          </div>
          <p className="mb-2 text-[10px] text-muted-foreground">Calendar range · current demo session only. No historical server data.</p>
          <ul className="space-y-2">
            {boardRows.map((r, i) => (<li key={`${board}-${r.user}-${i}`} className="flex items-center justify-between text-[11px]">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="w-3 shrink-0 text-muted-foreground tabular-nums">{i + 1}.</span>
                  <span className={`truncate ${r.user === "You" ? "font-bold text-gold" : "text-foreground/70"}`}>
                    {r.user}
                  </span>
                </span>
                <span className="flex shrink-0 items-center tabular-nums">
                  <span className="rounded bg-pump/20 px-1.5 py-0.5 text-[10px] font-bold text-pump-glow">
                    {r.multiplier.toFixed(2)}x
                  </span>
                </span>
              </li>))}
            {boardRows.length === 0 && (<li className="text-[11px] text-muted-foreground">No winners yet…</li>)}
          </ul>
        </div>)}

      {tab === "breakdown" && (<div role="tabpanel" id="panel-breakdown" aria-labelledby="tab-breakdown">
          {breakdown ?? (<p className="panel-surface rounded-2xl p-3 text-[11px] text-muted-foreground">
              Place a bet or buy a leak to see the payoff breakdown.
            </p>)}
        </div>)}
      </div>
    </section>);
}
