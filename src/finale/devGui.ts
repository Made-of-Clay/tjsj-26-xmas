import { config } from '../config';
import { getGui } from '../getGui';
import type { Finale } from './finale';

/** Dev-only shortcuts and tuning for the finale / ending card. */
export function addFinaleDevGui(finale: Finale): void {
    const folder = getGui().addFolder('Finale');
    folder.add({ forceFinale: () => finale.start(true) }, 'forceFinale').name('▶ force finale');
    folder
        .add(config.finale.mangerGlow, 'intensity', 0, 6, 0.05)
        .name('Manger glow intensity')
        .onChange(() => finale.applyMangerGlowIntensity());

    const r = config.finale.babyRotationDeg;
    const baby = folder.addFolder('Baby portrait rotation (deg)');
    baby.add(r, 'x', -180, 180, 1).name('x (pitch)');
    baby.add(r, 'y', -180, 180, 1).name('y (yaw)');
    baby.add(r, 'z', -180, 180, 1).name('z (roll)');
}
