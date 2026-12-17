import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { BarChart3, GripHorizontal, MessageSquare, Send, X } from "lucide-react";
const round1 = (v) => Math.round(v * 10) / 10;
const r1 = (min, max) => round1(min + Math.random() * (max - min));
// Snap to clean 0.5 steps so ranges are easy to read at a glance.
const snap = (v) => Math.round(v * 2) / 2;
// Exactly 4 ranges: 2 negative (dump zone) + 2 positive (pump zone);
// all values sit between -10 and 10, each range's width never exceeds 1.5x.
const freshPoll = () => {
    const opts = [];
    // Negative ranges: first starts between -10 and -4, second follows with a
    // gap; both are clamped to stay below zero.
    let start = snap(r1(-10, -4));
    for (let i = 0; i < 2; i++) {
        const min = start;
        const max = Math.min(-0.5, snap(min + r1(0.5, 1.5)));
        opts.push({ id: opts.length + 1, min, max, votes: Math.floor(Math.random() * 8) });
        start = snap(max + r1(0.5, 1.5));
        if (start > -1)
            start = -1;
    }
    // Positive ranges: first starts between 0.5 and 5, second follows with a
    // gap; both are clamped to stay above zero and inside 10.
    start = snap(r1(0.5, 5));
    for (let i = 0; i < 2; i++) {
        const min = start;
        const max = Math.min(10, snap(min + r1(0.5, 1.5)));
        opts.push({ id: opts.length + 1, min: Math.max(0.5, min), max, votes: Math.floor(Math.random() * 8) });
        start = snap(max + r1(0.5, 1.5));
    }
    return opts;
};
export const ChatPanel = forwardRef(function ChatPanel({ open, onClose, chat, onSend }, ref) {
    const [tab, setTab] = useState("chat");
    const [text, setText] = useState("");
    const [poll, setPoll] = useState(freshPoll);
    const [voted, setVoted] = useState(null);
    const messagesRef = useRef(null);
    const panelRef = useRef(null);
    const dragRef = useRef({ pointerId: -1, offsetX: 0, offsetY: 0 });
    const [position, setPosition] = useState(null);
    const totalVotes = useMemo(() => poll.reduce((s, o) => s + o.votes, 0), [poll]);
    useImperativeHandle(ref, () => ({
        resetPoll: () => {
            setPoll(freshPoll());
            setVoted(null);
        },
    }));
    useEffect(() => {
        if (open && tab === "chat" && messagesRef.current)
            messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
    }, [chat, open, tab]);
    useEffect(() => { if (!open)
        setPosition(null); }, [open]);
    if (!open)
        return null;
    const vote = (id) => {
        if (voted !== null)
            return;
        setPoll((p) => p.map((o) => (o.id === id ? { ...o, votes: o.votes + 1 } : o)));
        setVoted(id);
    };
    const startDrag = (event) => {
        const panel = panelRef.current;
        const parent = panel?.parentElement;
        if (!panel || !parent)
            return;
        const bounds = panel.getBoundingClientRect(), frame = parent.getBoundingClientRect();
        dragRef.current = {
            pointerId: event.pointerId,
            offsetX: event.clientX - bounds.left,
            offsetY: event.clientY - bounds.top,
        };
        setPosition({ left: bounds.left - frame.left, top: bounds.top - frame.top });
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
    };
    const moveDrag = (event) => {
        if (dragRef.current.pointerId !== event.pointerId)
            return;
        const panel = panelRef.current;
        const parent = panel?.parentElement;
        if (!panel || !parent)
            return;
        const frame = parent.getBoundingClientRect();
        const maxLeft = Math.max(0, parent.clientWidth - panel.offsetWidth);
        const maxTop = Math.max(0, parent.clientHeight - panel.offsetHeight);
        setPosition({
            left: Math.min(maxLeft, Math.max(0, event.clientX - frame.left - dragRef.current.offsetX)),
            top: Math.min(maxTop, Math.max(0, event.clientY - frame.top - dragRef.current.offsetY)),
        });
    };
    const stopDrag = (event) => {
        if (dragRef.current.pointerId !== event.pointerId)
            return;
        dragRef.current.pointerId = -1;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
    };
    const renderOption = (o) => {
        const pct = totalVotes > 0 ? Math.round((o.votes / totalVotes) * 100) : 0;
        const selected = voted === o.id;
        return (<button key={o.id} type="button" onClick={() => vote(o.id)} disabled={voted !== null} aria-pressed={selected} className={`relative min-h-7 overflow-hidden rounded-md border px-2 py-1 text-left text-[10px] font-bold tabular-nums transition-colors ${selected
                ? "border-gold/60 bg-gold/10 text-gold"
                : "border-border/60 bg-secondary/40 text-foreground/80 active:scale-[0.98]"}`}>
        <span aria-hidden="true" className={`absolute inset-y-0 left-0 ${selected ? "bg-gold/20" : o.max < 0 ? "bg-dump/15" : "bg-pump/15"}`} style={{ width: `${voted !== null ? pct : 0}%` }}/>
        <span className="relative flex items-center justify-between">
          <span>
            {o.min.toFixed(1)}x – {o.max.toFixed(1)}x
          </span>
          {voted !== null && (<span className={selected ? "text-gold" : "text-muted-foreground"}>{pct}%</span>)}
        </span>
      </button>);
    };
    return (<div ref={panelRef} style={position ? { left: position.left, top: position.top } : undefined} role="dialog" aria-label="Demo chat and polls" className={`pump-chat-window absolute z-30 flex flex-col rounded-2xl border border-border/60 ${position ? "" : "pump-chat-default"}`}>
      <div className="flex items-center justify-between border-b border-border/50 px-2 py-1">
        <button type="button" aria-label="Move chat window" title="Drag to move" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} className="mr-0.5 grid size-5 shrink-0 cursor-grab touch-none place-items-center rounded text-muted-foreground active:cursor-grabbing active:bg-secondary/60">
          <GripHorizontal className="size-3.5"/>
        </button>
        <div role="tablist" aria-label="Chat and poll" className="flex min-w-0 gap-0.5">
          <button type="button" role="tab" aria-selected={tab === "chat"} onClick={() => setTab("chat")} className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 font-display text-xs tracking-wider transition-colors ${tab === "chat" ? "bg-secondary/70 text-foreground" : "text-muted-foreground"}`}>
            <MessageSquare className="size-3"/>
            DEMO CHAT
          </button>
          <button type="button" role="tab" aria-selected={tab === "poll"} onClick={() => setTab("poll")} className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 font-display text-xs tracking-wider transition-colors ${tab === "poll" ? "bg-secondary/70 text-foreground" : "text-muted-foreground"}`}>
            <BarChart3 className="size-3"/>
            POLL
          </button>
        </div>
        <button type="button" aria-label="Close chat" onClick={onClose} className="grid size-5 place-items-center rounded bg-secondary/60">
          <X className="size-3"/>
        </button>
      </div>

      <p className="px-2 py-1 text-[10px] text-muted-foreground">Simulated chat and poll activity.</p>
      {tab === "chat" && (<>
          <div ref={messagesRef} role="tabpanel" aria-label="Chat messages" className="no-scrollbar flex-1 space-y-1 overflow-y-auto px-2 py-1.5">
            {chat.map((m) => (<div key={m.id} className="text-[10px] leading-snug">
                <span className={m.user === "You" ? "font-bold text-gold" : "font-bold text-pump-glow"}>
                  {m.user}:
                </span>{" "}
                <span className="text-foreground/80">{m.text}</span>
              </div>))}
          </div>
          <form className="flex gap-1 border-t border-border/50 p-1" onSubmit={(e) => {
                e.preventDefault();
                if (!text.trim())
                    return;
                onSend(text.trim());
                setText("");
            }}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Say something…" className="min-w-0 flex-1 rounded-md border border-input/60 bg-secondary/50 px-2 py-1 text-[10px] outline-none placeholder:text-muted-foreground focus:border-ring"/>
            <button type="submit" aria-label="Send message" className="grid size-6 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground active:scale-95">
              <Send className="size-3"/>
            </button>
          </form>
        </>)}

      {tab === "poll" && (<div role="tabpanel" aria-label="Price poll" className="flex flex-1 flex-col gap-1 overflow-y-auto px-2 py-1.5">
          <h3 className="text-[10px] font-bold tracking-wide text-foreground/90">
            Where will the price crash?
          </h3>
          <p className="flex items-center gap-1 text-[8px] font-bold tracking-[0.14em] text-dump-glow">
            <span aria-hidden="true">▼</span> DUMP · BELOW 0
          </p>
          {poll.filter((o) => o.max < 0).map(renderOption)}
          <p className="flex items-center gap-1 text-[8px] font-bold tracking-[0.14em] text-pump-glow">
            <span aria-hidden="true">▲</span> PUMP · ABOVE 0
          </p>
          {poll.filter((o) => o.max > 0).map(renderOption)}
          <p className="mt-auto text-[9px] text-muted-foreground">
            {voted !== null ? `${totalVotes} votes · locked in` : "Tap a target to vote"}
          </p>
        </div>)}
    </div>);
});
