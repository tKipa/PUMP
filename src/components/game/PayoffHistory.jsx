import { History } from "lucide-react";
const money = (v) => `${v < 0 ? "-" : "+"}$${Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
/** Cumulative session totals plus winner/loser round lists. */
export function PayoffHistory({ records }) {
    const staked = records.reduce((s, r) => s + r.staked, 0);
    const returned = records.reduce((s, r) => s + r.returned, 0);
    const leaks = records.reduce((s, r) => s + r.leakCost, 0);
    const net = records.reduce((s, r) => s + r.net, 0);
    const wins = records.filter((r) => r.net > 0);
    const losses = records.filter((r) => r.net <= 0);
    return (<section aria-label="Past payoff totals" className="panel-surface pump-total-card rounded-2xl p-3">
      <h3 className="flex items-center gap-1 text-xs font-bold tracking-[0.16em] text-muted-foreground">
        <History className="size-3.5"/> PAST PAYOFFS · SESSION TOTAL
      </h3>

      {records.length === 0 ? (<p className="mt-1 text-[10px] text-muted-foreground">
          No finished rounds yet — your totals appear here after the first round settles.
        </p>) : (<>
          <dl className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-xs">
            <div className="flex items-baseline gap-1">
              <dt className="text-muted-foreground">ROUNDS</dt>
              <dd className="ml-auto font-bold tabular-nums">{records.length}</dd>
            </div>
            <div className="flex items-baseline gap-1">
              <dt className="text-muted-foreground">WINNING</dt>
              <dd className="ml-auto font-bold tabular-nums">
                {wins.length}/{records.length}
              </dd>
            </div>
            <div className="flex items-baseline gap-1">
              <dt className="text-muted-foreground">STAKED</dt>
              <dd className="ml-auto font-bold tabular-nums text-dump-glow">{money(-staked)}</dd>
            </div>
            <div className="flex items-baseline gap-1">
              <dt className="text-muted-foreground">LEAKS</dt>
              <dd className="ml-auto font-bold tabular-nums text-gold">{money(-leaks)}</dd>
            </div>
            <div className="flex items-baseline gap-1">
              <dt className="text-muted-foreground">CASHED OUT</dt>
              <dd className="ml-auto font-bold tabular-nums text-pump-glow">{money(returned)}</dd>
            </div>
          </dl>

          <div className="mt-2 grid grid-cols-2 gap-2 border-t border-border pt-2">
            <div>
              <p className="mb-1 text-[11px] font-bold tracking-[0.10em] text-pump-glow">
                WINNERS ({wins.length})
              </p>
              <ul className="space-y-1">
                {wins.map((r, i) => (<li key={r.id} className="flex items-baseline gap-1 text-xs leading-tight">
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      #{records.length - i}
                    </span>
                    <span className={`shrink-0 font-bold ${r.side === "pump" ? "text-pump" : "text-dump"}`}>
                      {r.side.toUpperCase()} {r.multiplier.toFixed(2)}x
                    </span>
                    <span className="ml-auto shrink-0 font-bold tabular-nums text-pump-glow">
                      {money(r.net)}
                    </span>
                  </li>))}
                {wins.length === 0 && (<li className="text-[10px] text-muted-foreground">No winners yet.</li>)}
              </ul>
            </div>

            <div>
              <p className="mb-1 text-[11px] font-bold tracking-[0.10em] text-dump-glow">
                LOSERS ({losses.length})
              </p>
              <ul className="space-y-1">
                {losses.map((r, i) => (<li key={r.id} className="flex items-baseline gap-1 text-xs leading-tight">
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      #{records.length - wins.length - i}
                    </span>
                    <span className={`shrink-0 font-bold ${r.side === "pump" ? "text-pump" : "text-dump"}`}>
                      {r.side.toUpperCase()} {r.multiplier.toFixed(2)}x
                    </span>
                    <span className="ml-auto shrink-0 font-bold tabular-nums text-dump-glow">
                      {money(r.net)}
                    </span>
                  </li>))}
                {losses.length === 0 && (<li className="text-[10px] text-muted-foreground">No losses yet.</li>)}
              </ul>
            </div>
          </div>

          <div className="mt-2 flex items-baseline gap-1 border-t border-border pt-1 text-sm">
            <span className="font-bold tracking-[0.14em]">TOTAL NET</span>
            <span aria-live="polite" className={`ml-auto font-bold tabular-nums ${net < 0 ? "text-dump-glow" : "text-pump-glow"}`}>
              {money(net)}
            </span>
          </div>
        </>)}
    </section>);
}
