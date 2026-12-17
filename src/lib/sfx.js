// Neutral game cues only. No outcome-dependent audio.
let ctx = null;
let master = null;
let globalMuted = true;
const visible = () => typeof document !== 'undefined' && !document.hidden;

function audio() {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    try {
        if (!ctx || ctx.state === 'closed') {
            ctx = new AC();
            master = ctx.createGain();
            master.gain.value = globalMuted ? 0 : 1;
            master.connect(ctx.destination);
        }
        return ctx;
    } catch { return null; }
}

// Called on the explicit age-confirmation gesture; never plays a cue.
export function primeAudio() {
    if (!visible()) return;
    try {
        const ac = audio();
        if (ac && ac.state !== 'running') void ac.resume().catch(() => {});
    } catch { /* unavailable audio must never interrupt gameplay */ }
}

export function unlockAudio() {
    if (!globalMuted) primeAudio();
}

export function installAudioLifecycle() {
    if (typeof window === 'undefined') return () => {};
    const onGesture = () => {
        if (!globalMuted && ctx?.state !== 'running') unlockAudio();
    };
    const onVisibility = () => {
        if (!document.hidden && !globalMuted && ctx?.state !== 'running') unlockAudio();
    };
    window.addEventListener('pointerup', onGesture);
    window.addEventListener('keydown', onGesture);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
        window.removeEventListener('pointerup', onGesture);
        window.removeEventListener('keydown', onGesture);
        document.removeEventListener('visibilitychange', onVisibility);
        setSfxMuted(true);
    };
}

export function setSfxMuted(m) {
    globalMuted = !!m;
    if (master) master.gain.value = globalMuted ? 0 : 1;
}

function tone(freq, duration, level, delay = 0) {
    const ac = ctx;
    if (globalMuted || !visible() || !ac || ac.state !== 'running' || !master) return;
    try {
        const t = ac.currentTime + delay;
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(level, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
        osc.connect(g).connect(master);
        osc.onended = () => { osc.disconnect(); g.disconnect(); };
        osc.start(t);
        osc.stop(t + duration + 0.01);
    } catch { /* optional audio cannot change round state */ }
}

export function playActionClick() {
    if (globalMuted || !visible()) return;
    unlockAudio();
    tone(600, 0.045, 0.045);
}

// Identical quiet terminal-style notification on every round start.
export function playRoundStart() {
    tone(440, 0.20, 0.055);
    tone(660, 0.16, 0.018);
}

// Preserve silent hooks for all other events.
export function playBetClick(_side) {}
export function playCancelClick() {}
export function playCashout() {}
export function playCrash() {}
