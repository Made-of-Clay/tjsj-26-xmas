import { isMuted } from './sfx';

/**
 * Ambient music loop.
 *
 * TODO(asset): Drop your ambient loop at `public/audio/ambient.mp3` (or change
 * AMBIENT_MUSIC_URL below). The file is intentionally not bundled; missing file
 * fails silently until you add it.
 */
const AMBIENT_MUSIC_URL = '/audio/ambient.mp3'; // <-- update when you add the file

let audio: HTMLAudioElement | null = null;
let started = false;
let loadFailed = false;

function ensureAudio(): HTMLAudioElement {
    if (audio) return audio;
    audio = new Audio(AMBIENT_MUSIC_URL);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0.35;
    audio.addEventListener('error', () => {
        loadFailed = true;
    });
    return audio;
}

/** Call from a user gesture (Start). Starts looping music unless muted/missing. */
export function startAmbientMusic(): void {
    if (loadFailed) return;
    const el = ensureAudio();
    started = true;
    if (isMuted()) {
        el.pause();
        return;
    }
    void el.play().catch(() => {
        // Missing file / autoplay policy / unsupported format: stay silent.
    });
}

export function syncAmbientMusic(): void {
    if (!audio || !started || loadFailed) return;
    if (isMuted()) {
        audio.pause();
    } else {
        void audio.play().catch(() => {
            // ignore
        });
    }
}

export function stopAmbientMusic(): void {
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    started = false;
}
