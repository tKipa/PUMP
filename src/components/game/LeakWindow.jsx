import { useState } from "react";
import { ChevronUp, ChevronDown, Eye, X } from "lucide-react";
import { HOUSE_EDGE, LEAK_TIERS } from "@/lib/pump-engine";
export function LeakWindow({ phase, balance, leakOwned, hint, onBuyLeak, onClose }) {
    const [rulesOpen, setRulesOpen] = useState(false);
    return (<div className="pump-leak-window" role="dialog" aria-label="Insider leak">
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="flex items-center gap-1 text-[10px] font-bold tracking-[0.14em] text-gold">
                  <Eye className="size-3"/> INSIDER LEAK
                </h3>
                <button type="button" aria-label="Close leak shop" title="Close leak shop" onClick={() => onClose()} className="grid size-6 place-items-center rounded-md bg-secondary text-muted-foreground transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  <X className="size-3"/>
                </button>
              </div>

              {hint && <div className="rounded-lg border border-border p-2 text-xs"><strong className="text-gold">{hint.name} · {hint.confidence}%</strong><p>{hint.text}</p></div>}
              {!hint && phase !== "betting" && <p className="text-xs text-muted-foreground">Available during the next betting phase.</p>}
              <ul className="space-y-1">
                {LEAK_TIERS.map((t) => {
            const afford = balance >= t.usd;
            const pct = Math.round(t.probability * 100);
            return (<li key={t.id}>
                      <button type="button" disabled={!afford || phase !== "betting" || leakOwned} onClick={() => {
                    onBuyLeak(t);
                    // Keep the purchased hint visible in the window.
                }} title={phase !== "betting"
                    ? "Leaks can only be bought before the round starts"
                    : leakOwned
                        ? "You already own a leak this round"
                        : !afford
                            ? "Not enough balance"
                            : `Buy ${t.name} for $${t.usd}`} aria-label={`Buy ${t.name} leak for ${t.usd} USD: calls a move reaching ${t.threshold.toFixed(1)} times, true ${pct} percent of the time`} className="flex min-h-9 w-full items-center gap-2 rounded-md border border-border bg-secondary/50 px-2 py-1.5 text-left transition-colors hover:border-gold/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[0.98] disabled:opacity-50">
                        <span className="grid size-6 shrink-0 place-items-center rounded bg-gold/15 font-display text-xs text-gold">
                          {t.id}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[10px] font-bold tracking-wider">
                            {t.name}
                          </span>
                          <span className="block text-[9px] text-muted-foreground">
                            reaching +{t.threshold.toFixed(1)}x / −{t.threshold.toFixed(1)}x
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-xs font-bold tabular-nums text-gold">
                            ${t.usd}
                          </span>
                          <span className="block text-[9px] tabular-nums text-muted-foreground">
                            {pct}% true
                          </span>
                        </span>
                      </button>
                    </li>);
        })}
              </ul>

              <button type="button" onClick={() => setRulesOpen((v) => !v)} aria-expanded={rulesOpen} className="mt-1.5 flex w-full items-center justify-between rounded-md border border-border bg-secondary/20 px-2 py-1 text-[9px] font-bold tracking-[0.12em] text-gold transition-colors hover:bg-secondary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <span>HOW IT WORKS / RULES</span>
                {rulesOpen ? (<ChevronUp className="size-3"/>) : (<ChevronDown className="size-3"/>)}
              </button>

              <div className={`grid ${rulesOpen ? "grid-rows-[1fr] opacity-100 mt-1" : "grid-rows-[0fr] opacity-0"} transition-[grid-template-rows,opacity,margin] duration-200 ease-out`}>
                <div className="overflow-hidden">
                  <ul className="space-y-1 rounded-md border border-border bg-secondary/20 p-2 text-[10px] leading-snug text-muted-foreground">
                    <li>
                      A purchased signal uses the upcoming path before betting closes.
                    </li>
                    <li>
                      A leak names one side and a threshold: PUMP reaching +Xx, or DUMP below −Xx.
                    </li>
                    <li>
                      <b className="text-foreground/85">TIER 1 · $5</b> — move reaching +1.5x / −1.5x.
                      True about {Math.round(100 * LEAK_TIERS[0].probability)}% of the time.
                    </li>
                    <li>
                      <b className="text-foreground/85">TIER 2 · $10</b> — move reaching +2.0x / −2.0x.
                      True about {Math.round(100 * LEAK_TIERS[1].probability)}% of the time.
                    </li>
                    <li>
                      A call succeeds on the first touch by its named side, even if the other side later wins the round. Fees are separate from the base wager.
                    </li>
                    <li>One leak per round, pre-round only; it expires when the round starts.</li>
                    <li>
                      Rounds are generated with a fixed {(HOUSE_EDGE * 100).toFixed(0)}% house edge:
                      each side’s chance of reaching a quoted multiplier m above the pivot is {(1 - HOUSE_EDGE).toFixed(2)}/m.
                    </li>
                  </ul>
                </div>
              </div>
            </div>);
}
