import { config } from '../config';
import { getGui } from '../getGui';
import { getWorld } from '../world/worldStore';
import { avatarSplit, loadAvatarRig } from './avatarFigure';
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

    // Live tuning for the single-mesh avatar partition (named-part GLBs bypass
    // this split entirely). The rig rebuilds from the cached GLB on release.
    const rebuildAvatar = (): void => {
        void loadAvatarRig()
            .then((rig) => villager.setRig(rig))
            .catch(() => undefined);
    };
    const split = folder.addFolder('avatar split (single-mesh)');
    split.add(avatarSplit, 'hipY', 0.2, 0.6, 0.005).name('hip y').onFinishChange(rebuildAvatar);
    split
        .add(avatarSplit, 'shoulderY', 0.4, 0.95, 0.005)
        .name('shoulder y')
        .onFinishChange(rebuildAvatar);
    split.add(avatarSplit, 'armX', 0.3, 0.9, 0.005).name('arm x').onFinishChange(rebuildAvatar);
    split.add(avatarSplit, 'legX', 0.02, 0.35, 0.005).name('leg x').onFinishChange(rebuildAvatar);
}
