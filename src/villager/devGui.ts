import { config } from '../config';
import { getGui } from '../getGui';
import { getWorld } from '../world/worldStore';
import type { Villager } from './Villager';

/** Dev-only movement tuning plus a quick hook check for step 04. */
export function addVillagerDevGui(villager: Villager): void {
    const folder = getGui().addFolder('Villager');

    folder.add(config.movement, 'speed', 0.5, 6, 0.05).name('road speed');
    folder.add(config.movement, 'snowSpeedFactor', 0.2, 1.2, 0.01).name('snow factor');
    folder.add(config.movement, 'cornerRadius', 0, 0.45, 0.01).name('corner radius');

    folder
        .add({ walkToStable: () => villager.moveTo(getWorld().stable) }, 'walkToStable')
        .name('walk to stable');
    folder
        .add(
            {
                arriveBeside: () =>
                    villager.moveAdjacentTo({ cell: getWorld().stable, taskId: 'hook-test' }),
            },
            'arriveBeside',
        )
        .name('arrive beside (hook test)');
}
