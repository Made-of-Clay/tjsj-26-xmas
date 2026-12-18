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
} as const;
