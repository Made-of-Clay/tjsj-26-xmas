import { copy } from './copy';
import type { TaskCounts } from '../tasks/taskStore';

/**
 * DOM overlay above the canvas: title card, task counters, finale banner,
 * credits. Structure-only per the step spec — all wording comes from
 * `copy.ts` (TODO(copy) until approved). `pointer-events: none` so clicks
 * always reach the canvas.
 */
export interface Hud {
    update(counts: TaskCounts): void;
    /** Reveal the ending card, optionally with the swaddled-baby portrait. */
    showFinale(portrait?: HTMLCanvasElement): void;
    showSkipHint(): void;
    hideSkipHint(): void;
    reset(): void;
}

function slot(className: string, text: string, slotName: string): HTMLElement {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = text;
    element.dataset.copySlot = slotName;
    return element;
}

export function createHud(): Hud {
    const root = document.createElement('div');
    root.id = 'hud';

    // Title card (top centre).
    const titleCard = document.createElement('div');
    titleCard.className = 'hud-title-card';
    titleCard.appendChild(slot('hud-title', copy.title, 'title'));
    titleCard.appendChild(slot('hud-subtitle', copy.subtitle, 'subtitle'));

    // Counters (top edge, under the title).
    const counters = document.createElement('div');
    counters.className = 'hud-counters';
    const snow = slot('hud-counter', '', 'snowLabel');
    const lamps = slot('hud-counter', '', 'lampsLabel');
    counters.append(snow, lamps);

    // Finale card (hidden until all-tasks-complete): portrait, then verse.
    const finale = document.createElement('div');
    finale.className = 'hud-finale hidden';
    const portrait = document.createElement('div');
    portrait.className = 'hud-finale-portrait';
    finale.appendChild(portrait);
    finale.appendChild(slot('hud-finale-title', copy.finaleTitle, 'finaleTitle'));
    finale.appendChild(slot('hud-finale-body', copy.finaleBody, 'finaleBody'));

    // Credits (bottom corner) + cutscene skip hint (bottom centre).
    const credits = slot('hud-credits', copy.credits, 'credits');
    const skipHint = slot('hud-skip-hint hidden', copy.skipHint, 'skipHint');

    root.append(titleCard, counters, finale, credits, skipHint);
    document.body.appendChild(root);

    return {
        update(counts) {
            snow.textContent = `${copy.snowLabel} ${counts.snow.done}/${counts.snow.total}`;
            lamps.textContent = `${copy.lampsLabel} ${counts.lamps.done}/${counts.lamps.total}`;
        },
        showFinale(portraitCanvas) {
            if (portraitCanvas) portrait.replaceChildren(portraitCanvas);
            finale.classList.remove('hidden');
            skipHint.classList.add('hidden');
        },
        showSkipHint() {
            skipHint.classList.remove('hidden');
        },
        hideSkipHint() {
            skipHint.classList.add('hidden');
        },
        reset() {
            finale.classList.add('hidden');
        },
    };
}
