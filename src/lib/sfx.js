// Original low-volume ambient loop and stepper tones. No downloaded audio.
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
// Eight seconds of a stationary electronic bed: muted pulse, soft harmonic
// pad and sparse terminal-like ticks. No link to betting, multiplier or wins.
function ambientBuffer(ac) {
    const seconds = 8;
    const buffer = ac.createBuffer(1, Math.round(ac.sampleRate * seconds), ac.sampleRate);
    const samples = buffer.getChannelData(0);
    const tau = 2 * Math.PI;
    for (let i = 0; i < samples.length; i++) {
        const t = i / ac.sampleRate;
        const beat = t % 1;
        const tick = (t + .5) % 2;
        const envelope = Math.sin(Math.PI * Math.min(beat / .32, 1)) ** 2;
        const tickEnvelope = Math.sin(Math.PI * Math.min(tick / .08, 1)) ** 2;
        const pad = .16 * Math.sin(tau * 55 * t) + .08 * Math.sin(tau * 82.5 * t) + .06 * Math.sin(tau * 110 * t);
        const swell = .72 + .28 * Math.cos(tau * t / seconds);
        const pulse = .14 * envelope * Math.sin(tau * 110 * t);
        const terminal = .035 * tickEnvelope * Math.sin(tau * 440 * t);
        samples[i] = (pad * swell + pulse + terminal) * .32;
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
    const onGesture = () => { if (!unlocked)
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
function blip(freq, duration, gain, slideTo) {
    const ac = audio();
    if (!ac || !master)
        return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    g.gain.setValueAtTime(.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + .008);
    g.gain.exponentialRampToValueAtTime(.0001, t + duration);
    osc.connect(g).connect(master);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
    osc.start(t);
    osc.stop(t + duration + .02);
}
export function playStepTone(dir, level, atLimit = false) {
    if (globalMuted)
        return;
    unlockAudio();
    if (atLimit) {
        blip(300, .055, .025, 300);
        return;
    }
    const base = 440 * Math.pow(2, Math.max(0, Math.min(1, level)));
    if (dir === 'up')
        blip(base * .82, .12, .065, base * 1.22);
    else
        blip(base * 1.22, .12, .065, base * .82);
}
// Preserve the existing disabled bet/settlement/crash effects.
export function playBetClick(_side) { }
export function playCancelClick() { }
export function playCashout() { }
export function playCrash() { }
