import { getWorld } from '../world/worldStore';
import { getTasks } from '../tasks/taskStore';
import { findWalkPath } from '../world/grid';
import type { Vec2 } from '../world/types';

export interface ScoreSummary {
    moves: number;
    par: number;
    stars: number;
    bestForSeed: number | null;
    average: number | null;
    runs: number;
}

interface SeedBest {
    moves: number;
    stars: number;
}

interface PersistedScores {
    version: 1;
    runs: number;
    totalMoves: number;
    bestBySeed: Record<string, SeedBest>;
}

const STORAGE_KEY = 'little-light-score-v1';

let moves = 0;
let par = 0;

function clampMoves(value: number): number {
    return Math.max(0, Math.floor(value));
}

function emptyPersisted(): PersistedScores {
    return { version: 1, runs: 0, totalMoves: 0, bestBySeed: {} };
}

function loadPersisted(): PersistedScores {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return emptyPersisted();
        const parsed = JSON.parse(raw) as Partial<PersistedScores>;
        if (parsed.version !== 1 || typeof parsed !== 'object' || !parsed) return emptyPersisted();
        return {
            version: 1,
            runs: typeof parsed.runs === 'number' ? parsed.runs : 0,
            totalMoves: typeof parsed.totalMoves === 'number' ? parsed.totalMoves : 0,
            bestBySeed:
                parsed.bestBySeed && typeof parsed.bestBySeed === 'object'
                    ? (parsed.bestBySeed as Record<string, SeedBest>)
                    : {},
        };
    } catch {
        return emptyPersisted();
    }
}

function savePersisted(data: PersistedScores): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
        // ignore storage failures (private mode/quota)
    }
}

export function starsForMoves(moveCount: number, parValue: number): number {
    if (moveCount <= parValue) return 3;
    if (moveCount <= Math.ceil(parValue * 1.35)) return 2;
    return 1;
}

function key(cell: Vec2): string {
    return `${cell.x},${cell.z}`;
}

/**
 * Greedy nearest-next required task (snow + lamps) tour, counting tile steps.
 * Deterministic for a given world+tasks. Uses actual walk paths and treats
 * pending task cells as blocked until "cleared" in the simulation.
 */
export function computeGreedyTourPar(): number {
    const world = getWorld();
    const required = getTasks().filter((task) => task.kind !== 'bramble');
    const remaining = new Map<string, Vec2>();
    const blocked = new Set<string>();
    for (const task of required) {
        remaining.set(task.id, { ...task.cell });
        blocked.add(key(task.cell));
    }

    let pos: Vec2 = { x: world.gate.x, z: world.gate.z };
    let total = 0;

    while (remaining.size > 0) {
        let bestId: string | null = null;
        let bestSteps = Number.POSITIVE_INFINITY;
        let bestPathLen = Number.POSITIVE_INFINITY;
        let bestCell: Vec2 | null = null;

        for (const [id, cell] of remaining) {
            // allow stepping onto the target task cell itself; others remain blocked
            const path = findWalkPath(world, pos, cell, (x, z) => {
                if (x === cell.x && z === cell.z) return false;
                return blocked.has(`${x},${z}`);
            });
            if (!path) continue;
            const steps = Math.max(0, path.length - 1);
            if (
                steps < bestSteps ||
                (steps === bestSteps && path.length < bestPathLen) ||
                (steps === bestSteps && path.length === bestPathLen && id < (bestId ?? ''))
            ) {
                bestId = id;
                bestSteps = steps;
                bestPathLen = path.length;
                bestCell = cell;
            }
        }

        if (!bestId || !bestCell) {
            // Disconnected (shouldn't happen) — fall back to Manhattan so par isn't 0.
            let fallbackId: string | null = null;
            let fallbackDist = Number.POSITIVE_INFINITY;
            let fallbackCell: Vec2 | null = null;
            for (const [id, cell] of remaining) {
                const dist = Math.abs(pos.x - cell.x) + Math.abs(pos.z - cell.z);
                if (dist < fallbackDist || (dist === fallbackDist && id < (fallbackId ?? ''))) {
                    fallbackId = id;
                    fallbackDist = dist;
                    fallbackCell = cell;
                }
            }
            if (!fallbackId || !fallbackCell) break;
            total += fallbackDist;
            blocked.delete(key(fallbackCell));
            remaining.delete(fallbackId);
            pos = fallbackCell;
            continue;
        }

        total += bestSteps;
        blocked.delete(key(bestCell));
        remaining.delete(bestId);
        pos = bestCell;
    }

    // At least 1 so stars make sense.
    return Math.max(1, total);
}

export function resetScore(nextPar: number): void {
    moves = 0;
    par = Math.max(1, Math.floor(nextPar));
}

export function getMoves(): number {
    return moves;
}

export function getPar(): number {
    return par;
}

export function addMoves(steps: number): number {
    if (!Number.isFinite(steps) || steps <= 0) return moves;
    moves = clampMoves(moves + Math.floor(steps));
    return moves;
}

export function refundMoves(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) return moves;
    moves = clampMoves(moves - Math.floor(amount));
    return moves;
}

export function getScoreSummary(): ScoreSummary {
    const persisted = loadPersisted();
    const seed = String(getWorld().seed);
    const best = persisted.bestBySeed[seed];
    return {
        moves,
        par,
        stars: starsForMoves(moves, par),
        bestForSeed: best ? best.moves : null,
        average: persisted.runs > 0 ? persisted.totalMoves / persisted.runs : null,
        runs: persisted.runs,
    };
}

/** Record a completed run. Keeps best (lowest moves) per seed. */
export function recordCompletion(): ScoreSummary {
    const persisted = loadPersisted();
    const seed = String(getWorld().seed);
    const stars = starsForMoves(moves, par);
    const prev = persisted.bestBySeed[seed];
    if (!prev || moves < prev.moves) {
        persisted.bestBySeed[seed] = { moves, stars };
    } else if (moves === prev.moves && stars > prev.stars) {
        persisted.bestBySeed[seed] = { moves, stars };
    }
    persisted.runs += 1;
    persisted.totalMoves += moves;
    savePersisted(persisted);
    return getScoreSummary();
}
