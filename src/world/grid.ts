import { config } from '../config';
import {
    DIRS,
    maskHas,
    OPPOSITE_DIR,
    type Dir,
    type GridCell,
    type Vec2,
    type WorldGrid,
} from './types';

export function cellIndex(size: number, x: number, z: number): number {
    return z * size + x;
}

export function inBounds(size: number, x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x < size && z < size;
}

export function neighbourIndex(size: number, index: number, dir: Dir): number {
    const x = index % size;
    const z = Math.floor(index / size);
    const nx = x + [0, 1, 0, -1][dir];
    const nz = z + [-1, 0, 1, 0][dir];
    if (!inBounds(size, nx, nz)) return -1;
    return cellIndex(size, nx, nz);
}

export function cellAt(grid: WorldGrid, x: number, z: number): GridCell {
    if (!inBounds(grid.size, x, z)) {
        throw new Error(`[grid] cell ${x},${z} is outside the ${grid.size}x${grid.size} map`);
    }
    return grid.cells[cellIndex(grid.size, x, z)];
}

export function neighboursOf(grid: WorldGrid, cell: GridCell): Array<{ cell: GridCell; dir: Dir }> {
    const result: Array<{ cell: GridCell; dir: Dir }> = [];
    const index = cellIndex(grid.size, cell.x, cell.z);
    for (const dir of DIRS) {
        const neighbour = neighbourIndex(grid.size, index, dir);
        if (neighbour < 0) continue;
        result.push({ cell: grid.cells[neighbour], dir });
    }
    return result;
}

export function cellToWorld(grid: WorldGrid, cell: Vec2): { x: number; y: number; z: number } {
    const half = (grid.size - 1) / 2;
    return {
        x: (cell.x - half) * grid.tileSize,
        y: 0,
        z: (cell.z - half) * grid.tileSize,
    };
}

export function worldToCell(grid: WorldGrid, x: number, z: number): { x: number; z: number } {
    const half = (grid.size - 1) / 2;
    return {
        x: Math.round(x / grid.tileSize + half),
        z: Math.round(z / grid.tileSize + half),
    };
}

export function manhattan(a: Vec2, b: Vec2): number {
    return Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
}

/** BFS restricted to matching road sockets. Used for the finale trunk. */
export function findRoadPath(grid: WorldGrid, from: Vec2, to: Vec2): GridCell[] | null {
    const count = grid.size * grid.size;
    const start = cellIndex(grid.size, from.x, from.z);
    const goal = cellIndex(grid.size, to.x, to.z);
    const previous = new Int32Array(count).fill(-1);
    const seen = new Uint8Array(count);
    const queue = [start];
    let head = 0;

    seen[start] = 1;
    while (head < queue.length) {
        const index = queue[head++];
        if (index === goal) break;

        const cell = grid.cells[index];
        for (const dir of DIRS) {
            if (!maskHas(cell.roads, dir)) continue;
            const neighbour = neighbourIndex(grid.size, index, dir);
            if (neighbour < 0 || seen[neighbour]) continue;
            if (!maskHas(grid.cells[neighbour].roads, OPPOSITE_DIR[dir])) continue;
            seen[neighbour] = 1;
            previous[neighbour] = index;
            queue.push(neighbour);
        }
    }

    if (!seen[goal]) return null;

    const path: GridCell[] = [];
    let current = goal;
    while (current >= 0) {
        path.push(grid.cells[current]);
        if (current === start) break;
        current = previous[current];
    }
    return path.reverse();
}

export type CellBlocker = (x: number, z: number) => boolean;

/** Cheapest walkable route. Roads are fast, deep snow is slow. */
export function findWalkPath(
    grid: WorldGrid,
    from: Vec2,
    to: Vec2,
    isBlocked: CellBlocker = () => false,
): GridCell[] | null {
    const count = grid.size * grid.size;
    const start = cellIndex(grid.size, from.x, from.z);
    const goal = cellIndex(grid.size, to.x, to.z);
    const distance = new Float64Array(count).fill(Number.POSITIVE_INFINITY);
    const previous = new Int32Array(count).fill(-1);
    const done = new Uint8Array(count);
    distance[start] = 0;

    for (let step = 0; step < count; step++) {
        let best = -1;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (let index = 0; index < count; index++) {
            if (!done[index] && distance[index] < bestDistance) {
                bestDistance = distance[index];
                best = index;
            }
        }
        if (best < 0 || best === goal) break;
        done[best] = 1;

        for (const dir of DIRS) {
            const neighbour = neighbourIndex(grid.size, best, dir);
            if (neighbour < 0 || done[neighbour]) continue;
            const cell = grid.cells[neighbour];
            if (!cell.walkable) continue;
            // Pending task tiles (e.g. uncleared snow piles) are blocked.
            if (isBlocked(cell.x, cell.z) && !(cell.x === to.x && cell.z === to.z)) continue;
            const cost = cell.surface === 'path' ? config.path.roadCost : config.path.snowCost;
            const candidate = bestDistance + cost;
            if (candidate < distance[neighbour]) {
                distance[neighbour] = candidate;
                previous[neighbour] = best;
            }
        }
    }

    if (!Number.isFinite(distance[goal])) return null;

    const path: GridCell[] = [];
    let current = goal;
    while (current >= 0) {
        path.push(grid.cells[current]);
        if (current === start) break;
        current = previous[current];
    }
    return path.reverse();
}
