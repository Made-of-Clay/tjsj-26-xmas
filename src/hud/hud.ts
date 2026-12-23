import { copy } from './copy';
import type { TaskCounts } from '../tasks/taskStore';
import type { ScoreSummary } from '../game/scoreStore';

/**
 * DOM overlay above the canvas: title card, task counters, finale banner,
 * credits. Structure-only per the step spec — all wording comes from
 * `copy.ts`. `pointer-events: none` so clicks always reach the canvas,
 * except explicit controls.
 */
export interface Hud {
    update(counts: TaskCounts, score: ScoreSummary): void;
    /** Reveal the ending card, optionally with the swaddled-baby portrait. */
    showFinale(score: ScoreSummary, portrait?: HTMLCanvasElement): void;
    showSkipHint(): void;
    hideSkipHint(): void;
    showPanHint(): void;
    hidePanHint(): void;
    /** Briefly flash a counter and optionally show a floating +/- delta. */
    flashCounter(kind: 'snow' | 'lamp' | 'moves', delta?: number): void;
    reset(): void;
    onNewGame(handler: () => void): void;
}

function slot(className: string, text: string, slotName: string): HTMLElement {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = text;
    element.dataset.copySlot = slotName;
    return element;
}

interface Counter {
    root: HTMLElement;
    text: HTMLElement;
}

function counterSlot(slotName: string): Counter {
    const root = document.createElement('div');
    root.className = 'hud-counter';
    root.dataset.copySlot = slotName;
    const text = document.createElement('span');
    text.className = 'hud-counter-text';
    root.appendChild(text);
    return { root, text };
}

function starText(stars: number): string {
    const clamped = Math.max(0, Math.min(3, Math.floor(stars)));
    return `${'★'.repeat(clamped)}${'☆'.repeat(3 - clamped)}`;
}

function pulse(element: HTMLElement): void {
    element.classList.remove('hud-counter-flash');
    // Restart the animation even when triggered again quickly.
    void element.offsetWidth;
    element.classList.add('hud-counter-flash');
}

function floatDelta(anchor: HTMLElement, delta: number): void {
    if (delta === 0) return;
    // Negative = good (green, e.g. remaining down / steps refunded). Positive = cost (red).
    const label = document.createElement('span');
    label.className = `hud-counter-delta ${delta < 0 ? 'is-gain' : 'is-loss'}`;
    label.textContent = delta > 0 ? `+${delta}` : `${delta}`;
    anchor.appendChild(label);
    label.addEventListener('animationend', () => label.remove(), { once: true });
}

export function createHud(): Hud {
    let newGameHandler: (() => void) | null = null;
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
    const snow = counterSlot('snowLabel');
    const lamps = counterSlot('lampsLabel');
    const moves = counterSlot('movesLabel');
    counters.append(snow.root, lamps.root, moves.root);

    // Finale card (hidden until all-tasks-complete): portrait, then verse.
    const finale = document.createElement('div');
    finale.className = 'hud-finale hidden';
    const finaleBody = document.createElement('div');
    finaleBody.className = 'hud-finale-body-wrap';
    const portrait = document.createElement('div');
    portrait.className = 'hud-finale-portrait';
    finaleBody.appendChild(portrait);
    finaleBody.appendChild(slot('hud-finale-title', copy.finaleTitle, 'finaleTitle'));
    finaleBody.appendChild(slot('hud-finale-body', copy.finaleBody, 'finaleBody'));
    const scoreLine = slot('hud-score-stars', '', 'score');
    const scoreDetail = slot('hud-score-detail', '', 'scoreDetail');
    const scoreMeta = slot('hud-score-meta', '', 'scoreMeta');
    finaleBody.append(scoreLine, scoreDetail, scoreMeta);
    const newGameBtn = document.createElement('button');
    newGameBtn.type = 'button';
    newGameBtn.className = 'hud-button hud-new-game';
    newGameBtn.textContent = copy.newGameButton;
    newGameBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    newGameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        newGameHandler?.();
    });
    finaleBody.appendChild(newGameBtn);

    const minimizeBtn = document.createElement('button');
    minimizeBtn.type = 'button';
    minimizeBtn.className = 'hud-button hud-finale-minimize';
    minimizeBtn.textContent = copy.finaleMinimize;
    minimizeBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    minimizeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        finale.classList.add('minimized');
        showCardBtn.classList.remove('hidden');
    });

    finale.append(minimizeBtn, finaleBody);

    // Restore button shown while the finale card is minimized.
    const showCardBtn = document.createElement('button');
    showCardBtn.type = 'button';
    showCardBtn.className = 'hud-button hud-show-card hidden';
    showCardBtn.textContent = copy.showCardButton;
    showCardBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    showCardBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        finale.classList.remove('minimized');
        showCardBtn.classList.add('hidden');
    });

    // Credits (bottom corner) + cutscene skip hint (bottom centre).
    const credits = slot('hud-credits', copy.credits, 'credits');
    const skipHint = slot('hud-skip-hint hidden', copy.skipHint, 'skipHint');
    const panHint = slot('hud-pan-hint hidden', copy.panHint, 'panHint');

    root.append(titleCard, counters, finale, credits, skipHint, panHint, showCardBtn);
    document.body.appendChild(root);

    return {
        update(counts, score) {
            const snowRemaining = counts.snow.total - counts.snow.done;
            const lampsRemaining = counts.lamps.total - counts.lamps.done;
            snow.text.textContent = `${copy.snowLabel} ${snowRemaining}`;
            lamps.text.textContent = `${copy.lampsLabel} ${lampsRemaining}`;
            snow.root.classList.toggle('is-complete', snowRemaining === 0);
            lamps.root.classList.toggle('is-complete', lampsRemaining === 0);
            moves.text.textContent = `${copy.movesLabel} ${score.moves} (Par ${score.par})`;
        },
        showFinale(score, portraitCanvas) {
            if (portraitCanvas) portrait.replaceChildren(portraitCanvas);
            scoreLine.textContent = starText(score.stars);
            scoreDetail.textContent = `${copy.movesLabel}: ${score.moves} (Par ${score.par})`;
            const best =
                score.bestForSeed === null
                    ? '—'
                    : `${score.bestForSeed}${score.moves <= score.bestForSeed ? ' (new!)' : ''}`;
            const avg = score.average === null ? '—' : score.average.toFixed(1);
            scoreMeta.textContent = `Best for this seed: ${best} · Your avg: ${avg}`;
            finale.classList.remove('hidden');
            finale.classList.remove('minimized');
            showCardBtn.classList.add('hidden');
            skipHint.classList.add('hidden');
        },
        showSkipHint() {
            skipHint.classList.remove('hidden');
        },
        hideSkipHint() {
            skipHint.classList.add('hidden');
        },
        showPanHint() {
            panHint.classList.remove('hidden');
        },
        hidePanHint() {
            panHint.classList.add('hidden');
        },
        flashCounter(kind, delta) {
            const target = kind === 'snow' ? snow : kind === 'lamp' ? lamps : moves;
            pulse(target.root);
            if (delta !== undefined) floatDelta(target.root, delta);
        },
        reset() {
            finale.classList.add('hidden');
            finale.classList.remove('minimized');
            showCardBtn.classList.add('hidden');
            scoreLine.textContent = '';
            scoreDetail.textContent = '';
            scoreMeta.textContent = '';
            portrait.replaceChildren();
        },
        onNewGame(handler) {
            newGameHandler = handler;
        },
    };
}
