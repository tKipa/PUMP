import { Receipt } from "lucide-react";
import { cappedPayout } from "@/lib/pump-engine";
const money = (v) => `${v < 0 ? "-" : "+"}$${Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
/** USD-denominated breakdown of the leak call versus the eventual cashout. */
export function PayoffBreakdown({ phase, leakCost, leakTier, hintSide, accuracy, pump, dump, multiplier, activeSide, }) {
    const onHint = hintSide === "pump" ? pump : hintSide === "dump" ? dump : null;
    const other = hintSide === "pump" ? dump : hintSide === "dump" ? pump : null;
    const staked = (pump.placed ? pump.amount : 0) + (dump.placed ? dump.amount : 0);
    const returned = (pump.cashedAt !== null ? (pump.won ?? 0) : 0) + (dump.cashedAt !== null ? (dump.won ?? 0) : 0);
    const openOnHint = activeSide === hintSide && onHint?.placed && onHint.cashedAt === null ? cappedPayout(onHint.amount, multiplier) : 0;
    const net = returned - staked - leakCost;
    const rows = [
        ...(leakTier
            ? [
                {
                    label: `LEAK · ${leakTier}`,
                    value: -leakCost,
                    note: hintSide ? `calls ${hintSide.toUpperCase()} · ${accuracy}%` : undefined,
                    tone: "gold",
                },
            ]
            : []),
        { label: "STAKED", value: -staked, note: staked ? "pump + dump bets" : "no bet placed" },
        ...(onHint?.placed
            ? [
                {
                    label: "ON LEAK SIDE",
                    value: -onHint.amount,
                    note: `${hintSide?.toUpperCase()} follows the tip`,
                    tone: (hintSide === "pump" ? "pump" : "dump"),
                },
            ]
            : []),
        ...(other?.placed
            ? [{ label: "AGAINST THE TIP", value: -other.amount, note: "hedge" }]
            : []),
        { label: "CASHED OUT", value: returned, note: returned ? "settled" : "nothing yet" },
    ];
    return (<section aria-label="Payoff breakdown" className="panel-surface pump-total-card rounded-2xl p-3">
      <h3 className="flex items-center gap-1 text-xs font-bold tracking-[0.16em] text-muted-foreground">
        <Receipt className="size-3.5"/> PAYOFF BREAKDOWN
      </h3>
      <ul className="mt-1 space-y-1.5">
        {rows.map((r) => (<li key={r.label} className="flex items-baseline gap-1 text-xs leading-tight">
            <span className={`shrink-0 font-bold ${r.tone === "gold"
                ? "text-gold"
                : r.tone === "pump"
                    ? "text-pump"
                    : r.tone === "dump"
                        ? "text-dump"
                        : "text-foreground/80"}`}>
              {r.label}
            </span>
            {r.note && <span className="truncate text-muted-foreground">{r.note}</span>}
            <span className={`ml-auto shrink-0 tabular-nums font-bold ${r.value < 0 ? "text-dump-glow" : "text-pump-glow"}`}>
              {money(r.value)}
            </span>
          </li>))}
      </ul>
      <div className="mt-1 flex items-baseline gap-1 border-t border-border pt-1 text-sm">
        <span className="font-bold tracking-[0.14em]">NET</span>
        {phase === "running" && openOnHint > 0 && (<span className="truncate text-xs text-muted-foreground">
            estimated cash-out on {hintSide?.toUpperCase()}: +$
            {openOnHint.toLocaleString("en-US", { maximumFractionDigits: 2 })}
          </span>)}
        <span aria-live="polite" className={`ml-auto shrink-0 font-bold tabular-nums ${net < 0 ? "text-dump-glow" : "text-pump-glow"}`}>
          {money(net)}
        </span>
      </div>
    </section>);
}
