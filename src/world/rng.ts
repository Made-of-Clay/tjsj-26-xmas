export interface Rng {
    next(): number;
    int(maxExclusive: number): number;
    range(min: number, max: number): number;
    pick<T>(items: readonly T[]): T;
    shuffled<T>(items: readonly T[]): T[];
    chance(probability: number): boolean;
}

/** mulberry32: small, fast, deterministic for a given uint32 seed. */
export function createRng(seed: number): Rng {
    let state = seed >>> 0;

    function next(): number {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    function int(maxExclusive: number): number {
        return Math.floor(next() * maxExclusive);
    }

    return {
        next,
        int,
        range: (min, max) => min + next() * (max - min),
        pick: (items) => items[int(items.length)],
        shuffled: (items) => {
            const copy = items.slice();
            for (let i = copy.length - 1; i > 0; i--) {
                const j = int(i + 1);
                const tmp = copy[i];
                copy[i] = copy[j];
                copy[j] = tmp;
            }
            return copy;
        },
        chance: (probability) => next() < probability,
    };
}

/** Stable hash of a grid position in [0, 1). Used for cosmetic variation. */
export function hashCell(x: number, z: number, salt: number): number {
    let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(salt, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
