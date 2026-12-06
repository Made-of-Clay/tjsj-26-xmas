import { config } from '../config';
import { getGui } from '../getGui';
import { validateSeeds } from './validateWorld';

export function addWorldDevGui(onRegenerate: (seed: number) => void): void {
    const gui = getGui();
    const folder = gui.addFolder('World');
    const state = { seed: config.seed, count: 200 };

    const seedController = folder
        .add(state, 'seed', 1, 2 ** 31 - 1, 1)
        .name('seed')
        .onFinishChange((seed: number) => {
            config.seed = seed;
            onRegenerate(seed);
        });

    folder
        .add(
            {
                reroll: () => {
                    state.seed = Math.floor(Math.random() * (2 ** 31 - 1)) + 1;
                    seedController.updateDisplay();
                    config.seed = state.seed;
                    onRegenerate(state.seed);
                },
            },
            'reroll',
        )
        .name('🎲 reroll');

    folder.add(state, 'count', 1, 2000, 1).name('validate count');
    folder
        .add(
            {
                validate: () => {
                    const report = validateSeeds(config.seed, state.count);
                    console.table(
                        report.failures.length === 0
                            ? [{ checked: report.checked, failures: 0 }]
                            : report.failures.slice(0, 20),
                    );
                },
            },
            'validate',
        )
        .name('✅ validate seeds');
}
