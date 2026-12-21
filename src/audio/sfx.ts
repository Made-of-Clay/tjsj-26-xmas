import { config } from '../config';

/**
 * Audio: short synthesized cues + sampled SFX.
 * Created lazily on the first gesture to respect browser autoplay rules.
 */
let context: AudioContext | null = null;
let muted = false;
const activeSamples = new Set<HTMLAudioElement>();

const SNOW_SCOOP_SOUNDS = [
    '/sounds/snow-scoop-1.mp3',
    '/sounds/snow-scoop-2.mp3',
    '/sounds/snow-scoop-3.mp3',
];
const STICK_SOUNDS = ['/sounds/sticks-1.mp3', '/sounds/sticks-2.mp3', '/sounds/sticks-3.mp3'];
const FIRE_WOOSH_SOUND = '/sounds/fire-woosh-4.mp3';

function pickRandom(items: string[]): string {
    return items[Math.floor(Math.random() * items.length)];
}

function stopActiveSamples(): void {
    for (const audio of activeSamples) {
        audio.pause();
        audio.currentTime = 0;
    }
    activeSamples.clear();
}

function playSample(url: string, volume = 1): void {
    if (muted) return;
    try {
        const audio = new Audio(url);
        audio.preload = 'auto';
        audio.volume = Math.max(0, Math.min(1, volume * config.audio.volume));
        activeSamples.add(audio);
        const cleanup = () => {
            activeSamples.delete(audio);
        };
        audio.addEventListener('ended', cleanup, { once: true });
        audio.addEventListener('error', cleanup, { once: true });
        void audio.play().catch(() => {
            cleanup();
        });
    } catch {
        // Ignore unsupported/missing audio.
    }
}

export function setMuted(value: boolean): void {
    muted = value;
    if (muted) {
        // Pause/resume is handled by the music module; SFX are one-shots so we
        // just gate future playback. Suspending context also silences any ringing.
        stopActiveSamples();
        if (context && context.state === 'running') void context.suspend();
    } else if (context && context.state === 'suspended') {
        void context.resume();
    }
}

export function isMuted(): boolean {
    return muted;
}

export function toggleMuted(): boolean {
    setMuted(!muted);
    return muted;
}

function getContext(): AudioContext | null {
    if (context) {
        if (!muted && context.state === 'suspended') void context.resume();
        return context;
    }
    try {
        const AudioCtor =
            window.AudioContext ??
            (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return null;
        context = new AudioCtor();
        if (context.state === 'suspended') void context.resume();
        return context;
    } catch {
        return null;
    }
}

/** Call from a pointer gesture so later cues (e.g. the chime) can play. */
export function unlockAudio(): void {
    if (muted) return;
    getContext();
}

interface Tone {
    frequency: number;
    endFrequency?: number;
    type: OscillatorType;
    duration: number;
    gain: number;
    delay?: number;
}

function tone(ctx: AudioContext, spec: Tone): void {
    if (muted) return;
    const start = ctx.currentTime + (spec.delay ?? 0);
    const oscillator = ctx.createOscillator();
    const amplitude = ctx.createGain();
    oscillator.type = spec.type;
    oscillator.frequency.setValueAtTime(spec.frequency, start);
    if (spec.endFrequency) {
        oscillator.frequency.exponentialRampToValueAtTime(spec.endFrequency, start + spec.duration);
    }
    // Non-zero anchor for the exponential ramp, otherwise the envelope clicks.
    amplitude.gain.setValueAtTime(0.0001, start);
    amplitude.gain.exponentialRampToValueAtTime(
        Math.max(0.0002, spec.gain * config.audio.volume),
        start + 0.012,
    );
    amplitude.gain.exponentialRampToValueAtTime(0.0001, start + spec.duration);
    oscillator.connect(amplitude).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + spec.duration + 0.02);
}

/** Soft UI tick for a tap on a tile or task. */
export function playClick(): void {
    const ctx = getContext();
    if (!ctx) return;
    tone(ctx, {
        frequency: 740,
        endFrequency: 520,
        type: 'triangle',
        duration: 0.07,
        gain: 0.1,
    });
}

/** Bell-like chime when a torch lights; three decaying partials. */
export function playLampChime(): void {
    const ctx = getContext();
    if (!ctx) return;
    const partials: Array<[number, number, number]> = [
        [880, 0.75, 0.11],
        [1320, 0.6, 0.07],
        [1760, 0.45, 0.04],
    ];
    partials.forEach(([frequency, duration, gain], index) => {
        tone(ctx, {
            frequency,
            endFrequency: frequency * 0.985,
            type: 'sine',
            duration,
            gain,
            delay: index * 0.06,
        });
    });
}

/** Fire whoosh layered over lamp lighting. */
export function playFireWoosh(): void {
    // playSample(FIRE_WOOSH_SOUND, 0.9);
}

/** Snow-clearing scoop (random variant). */
export function playSnowClear(): void {
    playSample(pickRandom(SNOW_SCOOP_SOUNDS), 0.9);
}

/** Bramble/stick pickup (random variant). */
export function playBrambleClear(): void {
    playSample(pickRandom(STICK_SOUNDS), 0.9);
}

/** Wobbly, filtered bleat for the optional sheep in step 08. */
export function playSheepBleat(): void {
    const ctx = getContext();
    if (!ctx) return;
    const start = ctx.currentTime;
    const duration = 0.42;
    const oscillator = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const amplitude = ctx.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(250, start);
    oscillator.frequency.linearRampToValueAtTime(330, start + 0.12);
    oscillator.frequency.linearRampToValueAtTime(240, start + duration);
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    amplitude.gain.setValueAtTime(0.0001, start);
    amplitude.gain.exponentialRampToValueAtTime(0.075 * config.audio.volume, start + 0.04);
    amplitude.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(filter).connect(amplitude).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
}
