import type { Rng } from './rng';
import type { TileSet } from './tiles';

export interface WfcProblem {
    width: number;
    height: number;
    tileSet: TileSet;
    /** cells * variants, 1 = still possible. */
    initial: Uint8Array;
}

export interface WfcSolution {
    /** Variant id per cell, row-major. */
    variants: Int16Array;
    backtracks: number;
}

interface Decision {
    cell: number;
    /** Domain snapshot taken before this decision. */
    domain: Uint8Array;
    tried: Set<number>;
}

function neighbourOf(cell: number, dir: number, width: number, height: number): number {
    const x = cell % width;
    const z = Math.floor(cell / width);
    const offsets = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
    ];
    const [dx, dz] = offsets[dir];
    const nx = x + dx;
    const nz = z + dz;
    if (nx < 0 || nz < 0 || nx >= width || nz >= height) return -1;
    return nz * width + nx;
}

function propagate(domain: Uint8Array, problem: WfcProblem, seeds: number[]): boolean {
    const variantCount = problem.tileSet.variants.length;
    const allowed = new Uint8Array(variantCount);
    const queue = seeds.slice();
    let head = 0;

    while (head < queue.length) {
        const cell = queue[head++];
        const base = cell * variantCount;

        for (let dir = 0; dir < 4; dir++) {
            const neighbour = neighbourOf(cell, dir, problem.width, problem.height);
            if (neighbour < 0) continue;

            allowed.fill(0);
            for (let v = 0; v < variantCount; v++) {
                if (!domain[base + v]) continue;
                for (const accepted of problem.tileSet.compat[dir][v]) allowed[accepted] = 1;
            }

            const neighbourBase = neighbour * variantCount;
            let remaining = 0;
            let changed = false;
            for (let v = 0; v < variantCount; v++) {
                const index = neighbourBase + v;
                if (!domain[index]) continue;
                if (!allowed[v]) {
                    domain[index] = 0;
                    changed = true;
                } else {
                    remaining++;
                }
            }

            if (remaining === 0) return false;
            if (changed) queue.push(neighbour);
        }
    }

    return true;
}

function pickCell(domain: Uint8Array, problem: WfcProblem, rng: Rng): number {
    const variantCount = problem.tileSet.variants.length;
    const cellCount = problem.width * problem.height;
    let best = Number.POSITIVE_INFINITY;
    let candidates: number[] = [];

    for (let cell = 0; cell < cellCount; cell++) {
        let count = 0;
        const base = cell * variantCount;
        for (let v = 0; v < variantCount; v++) {
            if (domain[base + v]) count++;
        }
        if (count <= 1) continue;
        if (count < best) {
            best = count;
            candidates = [cell];
        } else if (count === best) {
            candidates.push(cell);
        }
    }

    if (candidates.length === 0) return -1;
    return candidates[rng.int(candidates.length)];
}

function pickVariant(
    domain: Uint8Array,
    cell: number,
    problem: WfcProblem,
    rng: Rng,
    excluded?: Set<number>,
): number {
    const variants = problem.tileSet.variants;
    const base = cell * variants.length;
    let total = 0;
    let fallback = -1;

    for (let v = 0; v < variants.length; v++) {
        if (!domain[base + v] || excluded?.has(v)) continue;
        fallback = v;
        total += variants[v].weight;
    }

    if (fallback < 0) return -1;
    if (total <= 0) {
        const options: number[] = [];
        for (let v = 0; v < variants.length; v++) {
            if (domain[base + v] && !excluded?.has(v)) options.push(v);
        }
        return options[rng.int(options.length)];
    }

    let roll = rng.next() * total;
    for (let v = 0; v < variants.length; v++) {
        if (!domain[base + v] || excluded?.has(v)) continue;
        roll -= variants[v].weight;
        if (roll <= 0) return v;
    }
    return fallback;
}

function constrain(domain: Uint8Array, cell: number, variant: number, variantCount: number): void {
    const base = cell * variantCount;
    for (let v = 0; v < variantCount; v++) {
        domain[base + v] = v === variant ? 1 : 0;
    }
}

function observe(domain: Uint8Array, problem: WfcProblem): Int16Array | null {
    const variantCount = problem.tileSet.variants.length;
    const cellCount = problem.width * problem.height;
    const result = new Int16Array(cellCount);

    for (let cell = 0; cell < cellCount; cell++) {
        let found = -1;
        let count = 0;
        const base = cell * variantCount;
        for (let v = 0; v < variantCount; v++) {
            if (!domain[base + v]) continue;
            found = v;
            count++;
        }
        if (count !== 1) return null;
        result[cell] = found;
    }

    return result;
}

/**
 * Hand-rolled WFC with weighted observation and chronological backtracking.
 * Domains are flat Uint8Array bitfields (cells * variants) so snapshots are cheap.
 */
export function solveWfc(problem: WfcProblem, rng: Rng, maxBacktracks: number): WfcSolution | null {
    const variantCount = problem.tileSet.variants.length;
    const domain = problem.initial.slice();
    const allCells: number[] = [];
    for (let cell = 0; cell < problem.width * problem.height; cell++) allCells.push(cell);

    if (!propagate(domain, problem, allCells)) return null;

    const decisions: Decision[] = [];
    let backtracks = 0;

    for (;;) {
        const cell = pickCell(domain, problem, rng);
        if (cell < 0) {
            const variants = observe(domain, problem);
            if (!variants) return null;
            return { variants, backtracks };
        }

        const snapshot = domain.slice();
        const choice = pickVariant(domain, cell, problem, rng);
        if (choice < 0) return null;

        decisions.push({ cell, domain: snapshot, tried: new Set([choice]) });
        constrain(domain, cell, choice, variantCount);

        if (propagate(domain, problem, [cell])) continue;

        let recovered = false;
        while (decisions.length > 0) {
            backtracks++;
            if (backtracks > maxBacktracks) return null;

            const decision = decisions[decisions.length - 1];
            domain.set(decision.domain);

            const next = pickVariant(domain, decision.cell, problem, rng, decision.tried);
            if (next < 0) {
                decisions.pop();
                continue;
            }

            decision.tried.add(next);
            constrain(domain, decision.cell, next, variantCount);
            if (propagate(domain, problem, [decision.cell])) {
                recovered = true;
                break;
            }
        }

        if (!recovered) return null;
    }
}
