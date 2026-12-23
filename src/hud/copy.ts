/**
 * ═══════════════════════════════════════════════════════════════════
 * ALL user-facing text lives here — EDIT THIS FILE (and only this one).
 * ═══════════════════════════════════════════════════════════════════
 *
 * Every value starting with `TODO(copy)` is a placeholder awaiting your
 * wording. Replace the value; the HUD picks it up automatically.
 * Do not change the keys unless the HUD layout changes too.
 */
export const copy = {
    /** HUD-SLOT: title card headline (top centre). */
    title: 'Little Light',
    /** HUD-SLOT: title card line under the headline. */
    subtitle: 'Prepare the way for this Little Light',
    /** HUD-SLOT: label before the snow counter, e.g. "Snow cleared". */
    snowLabel: 'Snow Piles',
    /** HUD-SLOT: label before the lamp counter, e.g. "Lamps lit". */
    lampsLabel: 'Unlit Torches',
    /** HUD-SLOT: label before the move counter. */
    movesLabel: 'Steps',
    /** HUD-SLOT: finale card headline (shown when all tasks complete). */
    finaleTitle: 'Isaiah 9:6',
    /** HUD-SLOT: finale card body — the verse under the swaddled baby. */
    finaleBody:
        '“For unto us a child is born, unto us a son is given: and the government shall be upon his shoulder: and his name shall be called Wonderful, Counsellor, The mighty God, The everlasting Father, The Prince of Peace.”',
    /** HUD-SLOT: credits line (bottom corner). */
    credits: 'TODO(credits)',
    /** HUD-SLOT: cutscene skip hint, e.g. "press space to skip". */
    skipHint: 'Skip Scene',
    /** HUD-SLOT: desktop camera-pan hint (bottom centre). */
    panHint: 'WASD / arrow keys to pan',

    // Start overlay
    startTagline: 'A small village waits in the winter night.',
    startPrompt: 'Clear the way and light the lamps for a coming child.',
    startButton: 'Start',
    startMutedButton: 'Start without Sound',

    // HUD controls
    newTownButton: 'New town',
    newGameButton: 'New Game',
    tutorialButton: 'Tutorial',
    finaleMinimize: 'Look around',
    showCardButton: 'Show Card',
    muteOnLabel: 'Sound: On',
    muteOffLabel: 'Sound: Off',
    followOnLabel: 'Follow: On',
    followOffLabel: 'Follow: Off',

    // Tutorial
    tutorialNext: 'Next',
    tutorialDone: 'Let’s go',
    tutorialSkip: 'Skip tutorial',
    tutorialSteps: [
        {
            title: 'Clear the snow',
            body: 'This is a snow pile. Your goal is to clear every snow pile and light every torch to prepare the way. (Sticks are optional & reduce your step count.)',
        },
        {
            title: 'Light the torches',
            body: 'This is a torch. Light all of them to finish. Click a torch (or a snow pile) to select it — green tiles show where you can stand.',
        },
        {
            title: 'Sticks & points',
            body: 'These are sticks (brambles). Clearing them is optional and refunds 2 Steps. Each tile move costs 1 Step: at/under Par = 3 stars, a bit over = 2, more = 1.',
        },
        {
            title: 'How to do it',
            body: 'Click the ground to move. Stand on a green tile by a selected snow pile, torch, or sticks, then click it again to clear/light it. On a computer, drag with right/middle mouse or use WASD/arrow keys to pan the camera.',
        },
    ],
} as const;
