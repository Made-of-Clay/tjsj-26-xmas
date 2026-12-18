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

function starText(stars: number): string {
    const clamped = Math.max(0, Math.min(3, Math.floor(stars)));
    return `${'★'.repeat(clamped)}${'☆'.repeat(3 - clamped)}`;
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
    const snow = slot('hud-counter', '', 'snowLabel');
    const lamps = slot('hud-counter', '', 'lampsLabel');
    const movesEl = slot('hud-counter', '', 'movesLabel');
    counters.append(snow, lamps, movesEl);

    // Finale card (hidden until all-tasks-complete): portrait, then verse.
    const finale = document.createElement('div');
    finale.className = 'hud-finale hidden';
    const portrait = document.createElement('div');
    portrait.className = 'hud-finale-portrait';
    finale.appendChild(portrait);
    finale.appendChild(slot('hud-finale-title', copy.finaleTitle, 'finaleTitle'));
    finale.appendChild(slot('hud-finale-body', copy.finaleBody, 'finaleBody'));
    const scoreLine = slot('hud-score-stars', '', 'score');
    const scoreDetail = slot('hud-score-detail', '', 'scoreDetail');
    const scoreMeta = slot('hud-score-meta', '', 'scoreMeta');
    finale.append(scoreLine, scoreDetail, scoreMeta);
    const newGameBtn = document.createElement('button');
    newGameBtn.type = 'button';
    newGameBtn.className = 'hud-button hud-new-game';
    newGameBtn.textContent = copy.newGameButton;
    newGameBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    newGameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        newGameHandler?.();
    });
    finale.appendChild(newGameBtn);

    // Credits (bottom corner) + cutscene skip hint (bottom centre).
    const credits = slot('hud-credits', copy.credits, 'credits');
    const skipHint = slot('hud-skip-hint hidden', copy.skipHint, 'skipHint');

    root.append(titleCard, counters, finale, credits, skipHint);
    document.body.appendChild(root);

    return {
        update(counts, score) {
            snow.textContent = `${copy.snowLabel} ${counts.snow.done}/${counts.snow.total}`;
            lamps.textContent = `${copy.lampsLabel} ${counts.lamps.done}/${counts.lamps.total}`;
            movesEl.textContent = `${copy.movesLabel} ${score.moves} (Par ${score.par})`;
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
