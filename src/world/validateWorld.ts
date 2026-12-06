import { generateWorld } from './generateWorld';
import { findRoadPath, neighbourIndex } from './grid';
import {
    DIRS,
    isPathTile,
    maskHas,
    OPPOSITE_DIR,
    type GridCell,
    type TileType,
    type WorldGrid,
} from './types';

function countTiles(world: WorldGrid, tile: TileType): number {
    return world.cells.filter((cell) => cell.tile === tile).length;
}

function roadReachableFromGate(world: WorldGrid): Set<number> {
    const size = world.size;
    const start = world.gate.z * size + world.gate.x;
    const seen = new Set<number>([start]);
    const queue = [start];
    let head = 0;

    while (head < queue.length) {
        const index = queue[head++];
        const cell = world.cells[index];
        for (const dir of DIRS) {
            if (!maskHas(cell.roads, dir)) continue;
            const neighbour = neighbourIndex(size, index, dir);
            if (neighbour < 0 || seen.has(neighbour)) continue;
            if (!maskHas(world.cells[neighbour].roads, OPPOSITE_DIR[dir])) continue;
            seen.add(neighbour);
            queue.push(neighbour);
        }
    }

    return seen;
}

export function validateWorld(world: WorldGrid): string[] {
    const problems: string[] = [];
    const size = world.size;

    if (world.cells.length !== size * size) {
        problems.push(`expected ${size * size} cells, found ${world.cells.length}`);
    }
    if (countTiles(world, 'gate') !== 1) problems.push('expected exactly one gate tile');
    if (countTiles(world, 'stable') !== 1) problems.push('expected exactly one stable tile');

    const gate = world.cells[world.gate.z * size + world.gate.x];
    if (!gate) {
        problems.push('gate is outside the grid');
    } else {
        const onEdge = gate.x === 0 || gate.z === 0 || gate.x === size - 1 || gate.z === size - 1;
        if (!onEdge) problems.push('gate is not on the map edge');
        if (!maskHas(gate.roads, world.gateDir)) problems.push('gate does not open inward');
    }

    for (const cell of world.cells) {
        const index = cell.z * size + cell.x;
        for (const dir of DIRS) {
            const neighbour = neighbourIndex(size, index, dir);
            const pointsOffMap =
                neighbour < 0 && (maskHas(cell.roads, dir) || maskHas(cell.buildings, dir));
            if (pointsOffMap) {
                problems.push(`edge at ${cell.x},${cell.z} points off the map`);
                continue;
            }
            if (neighbour < 0) continue;

            const other = world.cells[neighbour];
            const back = OPPOSITE_DIR[dir];
            if (maskHas(cell.roads, dir) !== maskHas(other.roads, back)) {
                problems.push(`road socket mismatch at ${cell.x},${cell.z} -> ${dir}`);
            }
            if (maskHas(cell.buildings, dir) !== maskHas(other.buildings, back)) {
                problems.push(`building socket mismatch at ${cell.x},${cell.z} -> ${dir}`);
            }
        }
    }

    const roadCells: GridCell[] = world.cells.filter((cell) => cell.roads !== 0);
    if (roadCells.length === 0) problems.push('no road cells generated');

    const reached = roadReachableFromGate(world);
    for (const cell of roadCells) {
        if (!reached.has(cell.z * size + cell.x)) {
            problems.push(`orphan road piece at ${cell.x},${cell.z}`);
        }
    }

    if (!findRoadPath(world, world.gate, world.stable)) {
        problems.push('no road path from gate to stable');
    }
    if (world.trunk.length < 2) problems.push('stored trunk is empty');

    for (const cell of world.cells) {
        if (isPathTile(cell.tile) && cell.surface !== 'path') {
            problems.push(`path tile at ${cell.x},${cell.z} has snow surface`);
        }
    }

    return problems;
}

export interface SeedReport {
    checked: number;
    failures: Array<{ seed: number; problems: string[] }>;
}

export function validateSeeds(firstSeed: number, count: number): SeedReport {
    const failures: SeedReport['failures'] = [];

    for (let offset = 0; offset < count; offset++) {
        const seed = firstSeed + offset;
        try {
            const world = generateWorld(seed);
            const problems = validateWorld(world);
            if (problems.length > 0) failures.push({ seed, problems });
        } catch (error) {
            failures.push({ seed, problems: [String(error)] });
        }
    }

    return { checked: count, failures };
}
