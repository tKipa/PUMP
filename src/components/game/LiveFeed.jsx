import { Eye, Trophy } from "lucide-react";
import { cappedPayout } from "@/lib/pump-engine";
export function LiveFeed({ liveBets, leakNotices = [], }) {
    const leaders = liveBets
        .filter((b) => b.cashedAt !== null)
        .sort((a, b) => cappedPayout(b.amount, b.cashedAt ?? 0) - cappedPayout(a.amount, a.cashedAt ?? 0))
        .slice(0, 5);
    return (<div className="grid grid-cols-2 gap-1.5 px-1.5 pb-1.5">
      <section className="panel-surface rounded-lg p-2">
        <h2 className="mb-1.5 text-[10px] font-bold tracking-[0.16em] text-muted-foreground">
          LIVE BETS
        </h2>
        <ul className="no-scrollbar h-14 space-y-1 overflow-y-auto">
          {leakNotices.map((n) => (<li key={n.id} className="animate-ticker-in flex items-center justify-between gap-1 rounded border border-gold/40 bg-gold/10 px-1 text-[11px] text-gold">
              <span className="flex min-w-0 items-center gap-1">
                <Eye className="size-2.5 shrink-0"/>
                <span className="truncate font-bold">{n.tier}</span>
                <span className="truncate opacity-80">{n.scenario}</span>
              </span>
              <span className="shrink-0 font-bold tabular-nums">{n.accuracy}%</span>
            </li>))}
          {liveBets.slice(0, 20).map((b) => (<li key={b.id} className="flex items-center justify-between text-[11px]">
              <span className={b.user === "You" ? "font-bold text-gold" : "text-foreground/70"}>
                {b.user}
              </span>
              <span className="flex items-center gap-1.5 tabular-nums">
                <span className={`rounded px-1 text-[9px] font-bold ${b.side === "pump" ? "bg-pump/20 text-pump-glow" : "bg-dump/20 text-dump-glow"}`}>
                  {b.side === "pump" ? "P" : "D"}
                </span>
                <span className="text-muted-foreground">${b.amount.toFixed(0)}</span>
                {b.cashedAt !== null && (<span className="font-bold text-pump-glow">{b.cashedAt.toFixed(2)}x</span>)}
              </span>
            </li>))}
          {liveBets.length === 0 && (<li className="text-[11px] text-muted-foreground">Waiting for bets…</li>)}
        </ul>
      </section>
      <section className="panel-surface rounded-lg p-2">
        <h2 className="mb-1.5 flex items-center gap-1 text-[10px] font-bold tracking-[0.16em] text-muted-foreground">
          <Trophy className="size-3 text-gold"/> LEADERBOARD
        </h2>
        <ul className="no-scrollbar h-14 space-y-1 overflow-y-auto">
          {leaders.map((b, i) => (<li key={b.id} className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5">
                <span className="text-muted-foreground">{i + 1}.</span>
                <span className={b.user === "You" ? "font-bold text-gold" : "text-foreground/70"}>
                  {b.user}
                </span>
              </span>
              <span className="font-bold tabular-nums text-pump-glow">
                +${cappedPayout(b.amount, b.cashedAt ?? 0).toFixed(0)}
              </span>
            </li>))}
          {leaders.length === 0 && (<li className="text-[11px] text-muted-foreground">No cashouts yet…</li>)}
        </ul>
      </section>
    </div>);
}
