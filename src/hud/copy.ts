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
    lampsLabel: 'Lit Torches',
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
    skipHint: 'TODO(skip)',

    // Start overlay
    startTagline: 'A small village waits in the winter night.',
    startPrompt: 'Clear the way and light the lamps for a coming child.',
    startButton: 'Start',
    startMutedButton: 'Start without Sound',

    // HUD controls
    newTownButton: 'New town',
    newGameButton: 'New Game',
    tutorialButton: 'Tutorial',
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
            title: 'Select a task',
            body: 'Click a snow pile or torch to select it. Green tiles show where you can stand to interact.',
        },
        {
            title: 'Move with care',
            body: 'Click the ground to move. Each tile step counts toward your Steps (try to beat Par).',
        },
        {
            title: 'Do the work',
            body: 'Stand on a green tile, then click the selected object to clear snow or light the torch.',
        },
        {
            title: 'Prepare the way',
            body: 'Clear snow and light all torches to finish. Brambles are optional and refund 2 steps when cleared.',
        },
    ],
} as const;
