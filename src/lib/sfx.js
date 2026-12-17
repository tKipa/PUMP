// Original low-volume ambient loop and neutral action clicks. No downloaded audio.
// The existing speaker control governs both; playback requires a user gesture.
let ctx = null;
let master = null;
let loop = null;
let music = null;
let globalMuted = true;
let unlocked = false;
function audio() {
    if (typeof window === 'undefined')
        return null;
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC)
        return null;
    try {
        if (!ctx || ctx.state === 'closed') {
            ctx = new AC();
            master = ctx.createGain();
            master.gain.value = globalMuted ? 0 : 1;
            master.connect(ctx.destination);
            loop = null;
        }
        return ctx;
    }
    catch {
        return null;
    }
}
// Original, steady ambient texture: constant harmony and tempo, no melody,
// rising tension, market-dependent effects or outcome-dependent cues.
function ambientBuffer(ac) {
    const seconds = 4;
    const buffer = ac.createBuffer(1, Math.round(ac.sampleRate * seconds), ac.sampleRate);
    const samples = buffer.getChannelData(0);
    const tau = 2 * Math.PI;
    for (let i = 0; i < samples.length; i++) {
        const t = i / ac.sampleRate;
        const pulse = 0.84 + 0.16 * Math.cos(tau * t);
        const bed = 0.16 * Math.sin(tau * 110 * t) + 0.045 * Math.sin(tau * 165 * t) + 0.035 * Math.sin(tau * 220 * t);
        samples[i] = bed * pulse * 0.36;
    }
    return buffer;
}
function stopMusic() {
    if (music) {
        try {
            music.stop();
        }
        catch { /* already stopped */ }
        music.disconnect();
        music = null;
    }
}
function startMusic() {
    if (!unlocked || globalMuted || document.hidden || music)
        return;
    const ac = audio();
    if (!ac || !master || ac.state !== 'running')
        return;
    loop ??= ambientBuffer(ac);
    const source = ac.createBufferSource();
    const gain = ac.createGain();
    source.buffer = loop;
    source.loop = true;
    gain.gain.setValueAtTime(0, ac.currentTime);
    gain.gain.linearRampToValueAtTime(.24, ac.currentTime + .45);
    source.connect(gain).connect(master);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    music = source;
    source.start();
}
export function unlockAudio() {
    if (globalMuted || typeof document === 'undefined' || document.hidden)
        return;
    const ac = audio();
    if (!ac)
        return;
    unlocked = true;
    if (ac.state === 'running')
        startMusic();
    else
        void ac.resume().then(startMusic).catch(() => undefined);
}
export function installAudioLifecycle() {
    if (typeof window === 'undefined')
        return () => { };
    const onGesture = () => { if (!unlocked || ctx?.state !== "running")
        unlockAudio(); };
    const onVisibility = () => {
        if (document.hidden)
            stopMusic();
        else if (unlocked && !globalMuted)
            unlockAudio();
    };
    window.addEventListener('pointerup', onGesture);
    window.addEventListener('keydown', onGesture);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
        window.removeEventListener('pointerup', onGesture);
        window.removeEventListener('keydown', onGesture);
        document.removeEventListener('visibilitychange', onVisibility);
        stopMusic();
        unlocked = false;
        if (master)
            master.gain.value = 0;
        globalMuted = true;
    };
}
export function setSfxMuted(m) {
    globalMuted = m;
    if (master)
        master.gain.value = m ? 0 : 1;
    if (m)
        stopMusic();
    else if (unlocked)
        unlockAudio();
}
// A single quiet, neutral click, identical on both action buttons.
// Only the actual Pump/Dump button handler invokes it (never auto events).
export function playActionClick() {
    if (globalMuted || typeof document === "undefined" || document.hidden) return;
    unlockAudio();
    const ac = audio();
    if (!ac || !master) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(600, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.045, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(g).connect(master);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
    osc.start(t);
    osc.stop(t + 0.05);
}
// Keep the engine's existing sound hooks inert to preserve its logic.
export function playBetClick(_side) {}
export function playCancelClick() {}
export function playCashout() {}
export function playCrash() {}
