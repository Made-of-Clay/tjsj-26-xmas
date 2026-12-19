import { config } from '../config';
import { isMuted } from './sfx';

/**
 * Ambient music: alternates between the two town tracks.
 * Starts on a user gesture (start overlay) and loops by alternating on track end.
 */
const MUSIC_TRACKS = ['/music/BethlehemNight-1-2.mp3', '/music/BethlehemNight-2.mp3'];

let audio: HTMLAudioElement | null = null;
let trackIndex = 0;
let started = false;
let loadFailed = false;

function pickNextIndex(): number {
    return (trackIndex + 1) % MUSIC_TRACKS.length;
}

function ensureAudio(): HTMLAudioElement {
    if (audio) return audio;
    audio = new Audio(MUSIC_TRACKS[trackIndex]);
    audio.preload = 'auto';
    audio.loop = false;
    audio.volume = 0.35 * config.audio.volume;
    audio.addEventListener('ended', () => {
        if (loadFailed) return;
        trackIndex = pickNextIndex();
        playCurrentTrack();
    });
    audio.addEventListener('error', () => {
        // Try the next track once; if both fail, stay silent.
        if (!loadFailed) {
            loadFailed = MUSIC_TRACKS.length <= 1;
            if (trackIndex < MUSIC_TRACKS.length - 1) {
                trackIndex = pickNextIndex();
                loadFailed = false;
                playCurrentTrack();
            } else {
                loadFailed = true;
            }
        }
    });
    return audio;
}

function playCurrentTrack(): void {
    if (!audio || !started || loadFailed || isMuted()) return;
    audio.src = MUSIC_TRACKS[trackIndex];
    audio.volume = 0.35 * config.audio.volume;
    audio.currentTime = 0;
    void audio.play().catch(() => {
        // Missing file / autoplay policy / unsupported format: stay silent.
    });
}

/** Call from a user gesture (Start). Starts music unless muted/missing. */
export function startAmbientMusic(): void {
    if (loadFailed) return;
    const el = ensureAudio();
    started = true;
    if (isMuted()) {
        el.pause();
        return;
    }
    // If already playing the current track, don't restart.
    if (!el.paused) return;
    el.src = MUSIC_TRACKS[trackIndex];
    el.volume = 0.35 * config.audio.volume;
    void el.play().catch(() => {
        // Missing file / autoplay policy / unsupported format: stay silent.
    });
}

export function syncAmbientMusic(): void {
    if (!audio || !started || loadFailed) return;
    audio.volume = 0.35 * config.audio.volume;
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
