import { getGui } from '../getGui';
import type { Finale } from './finale';

/** Dev-only shortcut: play the cutscene without clearing the tasks first. */
export function addFinaleDevGui(finale: Finale): void {
    const folder = getGui().addFolder('Finale');
    folder.add({ forceFinale: () => finale.start(true) }, 'forceFinale').name('▶ force finale');
}
