import { copy } from './copy';

const SEEN_KEY = 'little-light-tutorial-seen-v1';

export interface Tutorial {
    open(startAt?: number): void;
    close(markSeen?: boolean): void;
    isOpen(): boolean;
    shouldAutoShow(): boolean;
}

export type FocusTarget = HTMLElement | DOMRect | null;

interface Step {
    title: string;
    body: string;
}

interface TutorialOptions {
    /** Resolve the spotlight target for a step. Return null to use canvas center. */
    resolveFocus?: (index: number) => FocusTarget;
    onOpen?: () => void;
    onClose?: () => void;
}

function getSteps(): Step[] {
    return copy.tutorialSteps.map((s) => ({
        title: s.title,
        body: s.body,
    }));
}

export function createTutorial(options: TutorialOptions = {}): Tutorial {
    const steps = getSteps();
    let index = 0;
    let openState = false;

    const root = document.createElement('div');
    root.className = 'tutorial hidden';
    root.setAttribute('aria-hidden', 'true');

    const mask = document.createElement('div');
    mask.className = 'tutorial-mask';

    const spotlight = document.createElement('div');
    spotlight.className = 'tutorial-spotlight';

    const card = document.createElement('div');
    card.className = 'tutorial-card';
    const stepLabel = document.createElement('div');
    stepLabel.className = 'tutorial-step';
    const title = document.createElement('div');
    title.className = 'tutorial-title';
    const body = document.createElement('div');
    body.className = 'tutorial-body';
    const actions = document.createElement('div');
    actions.className = 'tutorial-actions';

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'hud-button tutorial-skip';
    skipBtn.textContent = copy.tutorialSkip;
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'hud-button hud-button-primary tutorial-next';
    nextBtn.textContent = copy.tutorialNext;

    actions.append(skipBtn, nextBtn);
    card.append(stepLabel, title, body, actions);
    root.append(mask, spotlight, card);
    document.body.appendChild(root);

    function clamp(n: number, min: number, max: number): number {
        return Math.max(min, Math.min(max, n));
    }

    function resolveRect(): DOMRect {
        const target = options.resolveFocus?.(index) ?? null;
        if (target instanceof DOMRect) return target;
        if (target instanceof HTMLElement) return target.getBoundingClientRect();
        // Center of canvas as fallback focus.
        const cx = window.innerWidth / 2;
        const cy = window.innerHeight / 2;
        return new DOMRect(cx - 90, cy - 70, 180, 140);
    }

    function position(): void {
        const pad = 10;
        const rect = resolveRect();
        const left = clamp(rect.left - pad, 8, window.innerWidth - 40);
        const top = clamp(rect.top - pad, 8, window.innerHeight - 40);
        const width = clamp(rect.width + pad * 2, 80, window.innerWidth - left - 8);
        const height = clamp(rect.height + pad * 2, 50, window.innerHeight - top - 8);

        spotlight.style.left = `${left}px`;
        spotlight.style.top = `${top}px`;
        spotlight.style.width = `${width}px`;
        spotlight.style.height = `${height}px`;

        // Place card below spotlight if room, else above.
        const cardMaxW = Math.min(420, window.innerWidth - 24);
        const preferredTop = top + height + 16;
        const placeBelow = preferredTop + 180 < window.innerHeight;
        card.style.maxWidth = `${cardMaxW}px`;
        card.style.left = `${clamp(left + width / 2 - cardMaxW / 2, 12, window.innerWidth - cardMaxW - 12)}px`;
        card.style.top = placeBelow
            ? `${preferredTop}px`
            : `${clamp(top - 190, 12, window.innerHeight - 200)}px`;
    }

    function render(): void {
        const step = steps[index];
        stepLabel.textContent = `Step ${index + 1} of ${steps.length}`;
        title.textContent = step.title;
        body.textContent = step.body;
        nextBtn.textContent = index === steps.length - 1 ? copy.tutorialDone : copy.tutorialNext;
        // Position now; the rAF loop keeps world-projected targets aligned.
        position();
    }

    function markSeen(): void {
        try {
            localStorage.setItem(SEEN_KEY, '1');
        } catch (e) {
            console.error(e);
        }
    }

    let raf = 0;
    function tickPosition(): void {
        if (!openState) return;
        position();
        raf = window.requestAnimationFrame(tickPosition);
    }

    function close(mark = false): void {
        if (!openState) return;
        if (mark) markSeen();
        openState = false;
        root.classList.add('hidden');
        root.setAttribute('aria-hidden', 'true');
        window.removeEventListener('resize', position);
        if (raf) window.cancelAnimationFrame(raf);
        raf = 0;
        options.onClose?.();
    }

    function open(startAt = 0): void {
        index = Math.max(0, Math.min(steps.length - 1, startAt));
        openState = true;
        root.classList.remove('hidden');
        root.setAttribute('aria-hidden', 'false');
        render();
        window.addEventListener('resize', position);
        if (raf) window.cancelAnimationFrame(raf);
        raf = window.requestAnimationFrame(tickPosition);
        options.onOpen?.();
    }

    skipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        close(true);
    });
    nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (index >= steps.length - 1) {
            close(true);
        } else {
            index += 1;
            render();
        }
    });
    // Prevent clicks inside tutorial from hitting the game.
    root.addEventListener('pointerdown', (e) => e.stopPropagation());

    return {
        open,
        close,
        isOpen: () => openState,
        shouldAutoShow: () => {
            try {
                return localStorage.getItem(SEEN_KEY) !== '1';
            } catch {
                return false;
            }
        },
    };
}
