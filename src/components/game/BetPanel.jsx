import { ArrowDownRight, ArrowUpRight, Minus, Plus } from "lucide-react";
import { playStepTone } from "@/lib/sfx";
import { useEffect, useState } from "react";
import { cappedPayout } from "@/lib/pump-engine";
function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
}
function EditableValue({ value, min, max, decimals, prefix, suffix, disabled, onCommit, ariaLabel, }) {
    const format = (v) => v.toFixed(decimals);
    const [text, setText] = useState(null);
    useEffect(() => {
        setText(null);
    }, [value, disabled]);
    const commit = (raw) => {
        setText(null);
        const parsed = Number.parseFloat(raw);
        if (!Number.isFinite(parsed) || parsed <= 0)
            return;
        onCommit(clamp(+parsed.toFixed(4), min, max));
    };
    return (<span className="flex min-w-0 flex-1 items-center justify-center gap-0.5 whitespace-nowrap text-xs font-bold tabular-nums">
      {prefix}
      <input type="text" inputMode="decimal" aria-label={ariaLabel} disabled={disabled} value={text ?? format(value)} onChange={(e) => {
            const v = e.target.value;
            if (/^\d*\.?\d*$/.test(v) && v.length <= 9)
                setText(v);
        }} onFocus={(e) => {
            setText(format(value));
            e.target.select();
        }} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                commit(e.target.value);
                e.target.blur();
            }
            else if (e.key === "Escape") {
                setText(null);
                e.target.blur();
            }
        }} className="w-full min-w-0 bg-transparent text-center text-xs font-bold tabular-nums outline-none [appearance:textfield] focus-visible:rounded focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed"/>
      {suffix}
    </span>);
}
function Stepper({ label, value, step, min, max, suffix, prefix, disabled, onChange, }) {
    return (<div className="flex min-w-0 flex-col">
      <div className="flex h-6 items-center justify-center text-[9px] font-bold tracking-[0.1em] text-muted-foreground">
        {label}
      </div>
      <div className="panel-surface flex min-h-11 items-center gap-0.5 rounded-lg p-0.5">

        <button type="button" aria-label={`Decrease ${label}`} title={`Decrease ${label}`} disabled={disabled} onClick={() => {
            const nv = clamp(+(value - step).toFixed(4), min, max);
            playStepTone("down", (nv - min) / (max - min || 1), nv === value);
            onChange(nv);
        }} className="grid size-6 min-h-11 min-w-7 shrink-0 place-items-center rounded-md bg-secondary text-foreground transition-colors hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-95 disabled:opacity-40 ">
          <Minus className="size-3.5"/>
        </button>
        <EditableValue ariaLabel={`${label} input`} value={value} min={min} max={max} decimals={2} prefix={prefix} suffix={suffix} disabled={disabled} onCommit={onChange}/>
        <button type="button" aria-label={`Increase ${label}`} title={`Increase ${label}`} disabled={disabled} onClick={() => {
            const nv = clamp(+(value + step).toFixed(4), min, max);
            playStepTone("up", (nv - min) / (max - min || 1), nv === value);
            onChange(nv);
        }} className="grid size-6 min-h-11 min-w-7 shrink-0 place-items-center rounded-md bg-secondary text-foreground transition-colors hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-95 disabled:opacity-40 ">
          <Plus className="size-3.5"/>
        </button>
      </div>
    </div>);
}
function ActionButton({ side, phase, bet, otherPlaced, multiplier, active, affordable, onPlace, onCancel, onCashout, }) {
    const isPump = side === "pump";
    const base = "pump-side-action relative min-w-0 flex-1 rounded-lg px-3 py-3 text-left disabled:opacity-60";
    const skin = isPump
        ? "border border-pump/60 text-pump-foreground"
        : "border border-dump/60 text-dump-foreground";
    const style = {
        background: isPump ? "var(--pump-action, var(--pump))" : "var(--dump-action, var(--dump))",
    };
    let title = isPump ? "Pump" : "Dump";
    let sub = `${bet.amount.toFixed(2)} GEL · DEMO`;
    let handler = onPlace;
    let disabled = false;
    if (phase === "betting" && otherPlaced && !bet.placed) {
        sub = "ONE SIDE PER ROUND";
        disabled = true;
        handler = () => { };
    }
    if (phase === "betting" && !bet.placed && !otherPlaced && !affordable) {
        sub = "INSUFFICIENT DEMO FUNDS";
        disabled = true;
    }
    if (phase === "betting" && bet.placed) {
        title = "CANCEL";
        sub = `₾${bet.amount.toFixed(0)} PLACED`;
        handler = onCancel;
    }
    else if (phase !== "betting") {
        if (!bet.placed) {
            title = isPump ? "Pump" : "Dump";
            sub = "WAIT FOR NEXT ROUND";
            disabled = true;
            handler = () => { };
        }
        else if (bet.cashedAt !== null) {
            title = `+₾${(bet.won ?? 0).toFixed(0)}`;
            sub = `CASHED @ ${bet.cashedAt.toFixed(2)}x`;
            disabled = true;
            handler = () => { };
        }
        else if (phase === "crashed") {
            title = "REKT";
            sub = `-₾${bet.amount.toFixed(0)}`;
            disabled = true;
            handler = () => { };
        }
        else if (active) {
            title = "CASH OUT";
            sub = `₾${cappedPayout(bet.amount, multiplier).toFixed(0)} @ ${multiplier.toFixed(2)}x`;
            handler = onCashout;
        }
        else {
            title = "FROZEN";
            sub = "WRONG SIDE OF THE PIVOT";
            disabled = true;
            handler = () => { };
        }
    }
    return (<button type="button" onClick={handler} disabled={disabled} aria-label={`${title} — ${sub}`} className={`${base} ${skin} min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`} style={style}>
      <span className="flex items-center gap-1.5">
        {isPump ? (<ArrowUpRight className="size-5 shrink-0" strokeWidth={3}/>) : (<ArrowDownRight className="size-5 shrink-0" strokeWidth={3}/>)}
        <span className={`font-display leading-none ${title.startsWith("+₾") ? "text-3xl" : "text-2xl"}`}>{title}</span>
      </span>
      <span className={`mt-1 block text-center font-bold ${sub.startsWith("₾") && sub.includes("@") ? "font-display text-lg leading-none tracking-wide opacity-100" : "text-[10px] tracking-[0.12em] opacity-80"}`}>{sub}</span>
    </button>);
}
export function BetPanel({ phase, balance, onUpdate, pump, dump, multiplier, activeSide, onPlace, onCancel, onCashout, }) {
    const locked = phase !== "betting";
    // Existing demo range is ₾1–₾500. Do not edit a committed stake.
    const maxStake = Math.min(500, Math.floor(balance));
    const stakeLocked = locked || pump.placed || dump.placed || maxStake < 1;
    const [panelModes, setPanelModes] = useState({ pump: "bet", dump: "bet" });
    return (<div className="pump-betting">
      <div className="pump-betting-title"><span>ROUND CONTROLS</span><span title="One side per round · maximum gross payout per bet">MAX WIN ₾50,000</span></div>

      {["pump", "dump"].map((side) => {
            const bet = side === "pump" ? pump : dump;
            const other = side === "pump" ? dump : pump;
            const setStake = (v) => {
                if (!stakeLocked)
                    onUpdate(side, { amount: clamp(v, 1, maxStake) });
            };
            const sideLabel = side.toUpperCase();
            return (<section key={side} className="pump-bet-card" data-side={side} aria-label={`${sideLabel} bet panel`}>
            <div className="pump-bet-heading">
              <span className="pump-bet-direction">{side === "pump" ? <ArrowUpRight size={20}/> : <ArrowDownRight size={20}/>} {sideLabel}</span>
              <div className="pump-bet-mode" role="group" aria-label={`${sideLabel} controls`}>
                {["bet", "auto"].map(mode => <button key={mode} type="button" aria-pressed={panelModes[side] === mode} onClick={() => setPanelModes(old => ({ ...old, [side]: mode }))}>{mode === "bet" ? "Bet" : `Auto${bet.autoEnabled ? " · ON" : ""}`}</button>)}
              </div>
              <span className="pump-bet-limits">₾1–₾500</span>
            </div>
            <div className="pump-bet-body">
              <div className="pump-bet-left">
              <Stepper label={`${sideLabel} STAKE`} value={bet.amount} step={5} min={1} max={Math.max(1, maxStake)} prefix="₾" disabled={stakeLocked} onChange={setStake}/>
            <div className="pump-stake-shortcuts" aria-label={`${sideLabel} demo stake shortcuts`}>
              {[1, 5, 10].map((amount) => <button key={amount} type="button" disabled={stakeLocked} aria-label={`${sideLabel} increase stake ${amount} GEL`} onClick={() => { const nv = clamp(bet.amount + amount, 1, maxStake); playStepTone("up", (nv - 1) / (maxStake - 1 || 1), nv === bet.amount); setStake(nv); }} className="pump-stake-chip">+{amount}</button>)}
            </div>
              </div>
            <ActionButton side={side} phase={phase} bet={bet} otherPlaced={other.placed} multiplier={multiplier} active={activeSide === side} affordable={bet.amount >= 1 && bet.amount <= 500 && bet.amount <= balance} onPlace={() => onPlace(side)} onCancel={() => onCancel(side)} onCashout={() => onCashout(side)}/>
            </div>
            {panelModes[side] === "auto" && (<div className="pump-auto-field">
                <div className="pump-auto-heading"><span>AUTO CASH-OUT</span><button type="button" role="switch" aria-checked={bet.autoEnabled} aria-label={`${sideLabel} auto cash-out`} onClick={() => onUpdate(side, { autoEnabled: !bet.autoEnabled })} className="pump-auto-switch">{bet.autoEnabled ? "ON" : "OFF"}</button></div>
                <div className="pump-auto-input"><button type="button" className="pump-auto-step" aria-label={`${sideLabel} decrease auto cash-out`} disabled={!bet.autoEnabled} onClick={() => onUpdate(side, { autoCashout: clamp(+(bet.autoCashout - .5).toFixed(2), 1.1, 1000) })}><Minus size={13}/></button><EditableValue ariaLabel={`${sideLabel} auto cash-out multiplier`} value={bet.autoCashout} min={1.1} max={1000} decimals={2} suffix="×" disabled={!bet.autoEnabled} onCommit={(v) => onUpdate(side, { autoCashout: v })}/><button type="button" className="pump-auto-step" aria-label={`${sideLabel} increase auto cash-out`} disabled={!bet.autoEnabled} onClick={() => onUpdate(side, { autoCashout: clamp(+(bet.autoCashout + .5).toFixed(2), 1.1, 1000) })}><Plus size={13}/></button></div>
              </div>)}
          </section>);
        })}
      {stakeLocked && (pump.placed || dump.placed) && <p className="pump-stake-range">Stake locked until cancellation or next round.</p>}
    </div>);
}
