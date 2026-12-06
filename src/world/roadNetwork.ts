import { config } from '../config';
import { neighbourIndex } from './grid';
import type { Rng } from './rng';
import {
    DIRS,
    dirBit,
    maskCount,
    maskDirs,
    OPPOSITE_DIR,
    type Dir,
    type EdgeMask,
    type TileType,
} from './types';

export interface CommittedCell {
    tile: TileType;
    roads: EdgeMask;
}

export interface RoadNetwork {
    gateIndex: number;
    gateDir: Dir;
    stableIndex: number;
    /** Every cell that owns a road edge: paved cells, gate, stable, lane-end houses. */
    cells: Map<number, CommittedCell>;
    paved: Set<number>;
}

function indexOf(size: number, x: number, z: number): number {
    return z * size + x;
}

function toXY(index: number, size: number): { x: number; z: number } {
    return { x: index % size, z: Math.floor(index / size) };
}

function manhattan(size: number, a: number, b: number): number {
    const pa = toXY(a, size);
    const pb = toXY(b, size);
    return Math.abs(pa.x - pb.x) + Math.abs(pa.z - pb.z);
}

function isAdjacent(size: number, a: number, b: number): boolean {
    return DIRS.some((dir) => neighbourIndex(size, a, dir) === b);
}

function pickGate(rng: Rng, size: number): { index: number; dir: Dir } {
    const inward = rng.pick(DIRS);
    const along = 1 + rng.int(size - 2);
    let x = along;
    let z = along;
    if (inward === 0) z = size - 1;
    else if (inward === 1) x = 0;
    else if (inward === 2) z = 0;
    else x = size - 1;
    return { index: indexOf(size, x, z), dir: inward };
}

function pickStable(rng: Rng, size: number, gateIndex: number): number | null {
    const gate = toXY(gateIndex, size);
    const candidates: number[] = [];
    for (let index = 0; index < size * size; index++) {
        if (index === gateIndex || isAdjacent(size, index, gateIndex)) continue;
        const cell = toXY(index, size);
        // Keep the stable away from the rim so the trunk actually crosses town.
        if (cell.x < 2 || cell.z < 2 || cell.x > size - 3 || cell.z > size - 3) continue;
        const distance = Math.abs(cell.x - gate.x) + Math.abs(cell.z - gate.z);
        if (distance >= config.road.minGateToStableDistance) candidates.push(index);
    }
    if (candidates.length === 0) return null;
    return rng.pick(candidates);
}

function orderedNeighbours(rng: Rng, size: number, cell: number, goal: number): number[] {
    const list: Array<{ index: number; score: number }> = [];
    for (const dir of DIRS) {
        const index = neighbourIndex(size, cell, dir);
        if (index < 0) continue;
        list.push({ index, score: manhattan(size, index, goal) + rng.next() * 4 });
    }
    list.sort((a, b) => a.score - b.score);
    return list.map((entry) => entry.index);
}

/** Deep, corridor-thick path search: a cell may only touch the path it grows from. */
function digTrunk(
    rng: Rng,
    size: number,
    start: number,
    gateIndex: number,
    stableIndex: number,
): number[] | null {
    if (isAdjacent(size, start, stableIndex)) return [start];

    const committed = new Set<number>([gateIndex, stableIndex, start]);
    const path = [start];
    const maxLength = config.road.maxTrunkLength;

    interface Frame {
        cell: number;
        order: number[];
        next: number;
    }

    const frames: Frame[] = [
        { cell: start, order: orderedNeighbours(rng, size, start, stableIndex), next: 0 },
    ];

    function isCandidate(cell: number, parent: number): boolean {
        if (cell < 0 || cell === gateIndex || cell === stableIndex) return false;
        if (committed.has(cell)) return false;
        let count = 0;
        for (const dir of DIRS) {
            const neighbour = neighbourIndex(size, cell, dir);
            if (neighbour < 0 || neighbour === stableIndex) continue;
            if (neighbour === parent) {
                count++;
            } else if (committed.has(neighbour)) {
                count += 10;
            }
        }
        return count === 1;
    }

    while (frames.length > 0) {
        const frame = frames[frames.length - 1];
        if (frame.next >= frame.order.length) {
            frames.pop();
            if (frames.length > 0) {
                committed.delete(frame.cell);
                path.pop();
            }
            continue;
        }

        const next = frame.order[frame.next++];
        if (!isCandidate(next, frame.cell)) continue;
        if (path.length >= maxLength) continue;

        path.push(next);
        if (isAdjacent(size, next, stableIndex)) return path;

        committed.add(next);
        frames.push({
            cell: next,
            order: orderedNeighbours(rng, size, next, stableIndex),
            next: 0,
        });
    }

    return null;
}

function isBranchCandidate(
    size: number,
    cell: number,
    parent: number,
    committed: Set<number>,
    laneHouses: Set<number>,
    gateIndex: number,
    stableIndex: number,
): boolean {
    if (cell < 0 || committed.has(cell)) return false;
    if (cell === gateIndex || cell === stableIndex) return false;

    let count = 0;
    for (const dir of DIRS) {
        const neighbour = neighbourIndex(size, cell, dir);
        if (neighbour < 0) continue;
        if (neighbour === gateIndex || neighbour === stableIndex || laneHouses.has(neighbour)) {
            return false;
        }
        if (committed.has(neighbour)) count++;
    }
    return count === 1 && parent >= 0;
}

function growBranches(
    rng: Rng,
    size: number,
    committed: Set<number>,
    paved: Set<number>,
    laneHouses: Set<number>,
    gateIndex: number,
    stableIndex: number,
): void {
    const maxCells = config.road.maxCommittedCells;

    for (let attempt = 0; attempt < config.road.branchAttempts; attempt++) {
        const room = maxCells - committed.size;
        if (room < 1) return;

        const starts = [...paved];
        if (starts.length === 0) return;
        const start = rng.pick(starts);
        const maxLength = Math.min(config.road.maxBranchLength, room);

        for (const dir of rng.shuffled(DIRS)) {
            const first = neighbourIndex(size, start, dir);
            if (
                !isBranchCandidate(
                    size,
                    first,
                    start,
                    committed,
                    laneHouses,
                    gateIndex,
                    stableIndex,
                )
            ) {
                continue;
            }

            const branch = [first];
            committed.add(first);

            while (branch.length < maxLength && !rng.chance(0.3)) {
                const tail = branch[branch.length - 1];
                const options: number[] = [];
                for (const nextDir of rng.shuffled(DIRS)) {
                    const candidate = neighbourIndex(size, tail, nextDir);
                    if (
                        isBranchCandidate(
                            size,
                            candidate,
                            tail,
                            committed,
                            laneHouses,
                            gateIndex,
                            stableIndex,
                        )
                    ) {
                        options.push(candidate);
                    }
                }
                if (options.length === 0) break;
                branch.push(options[0]);
                committed.add(options[0]);
            }

            for (let i = 0; i < branch.length - 1; i++) paved.add(branch[i]);
            laneHouses.add(branch[branch.length - 1]);
            break;
        }
    }
}

function edgeMaskFor(size: number, index: number, committed: Set<number>): EdgeMask {
    let mask = 0;
    for (const dir of DIRS) {
        const neighbour = neighbourIndex(size, index, dir);
        if (neighbour >= 0 && committed.has(neighbour)) mask |= dirBit(dir);
    }
    return mask;
}

function roadTileFor(mask: EdgeMask): TileType {
    const dirs = maskDirs(mask);
    if (dirs.length === 2) {
        return OPPOSITE_DIR[dirs[0]] === dirs[1] ? 'road-straight' : 'road-corner';
    }
    if (dirs.length === 3) return 'road-t';
    if (dirs.length === 4) return 'road-cross';
    throw new Error(`[road] invalid road cell with ${maskCount(mask)} edges`);
}

export function buildRoadNetwork(rng: Rng, size: number): RoadNetwork | null {
    const gate = pickGate(rng, size);
    const stableIndex = pickStable(rng, size, gate.index);
    if (stableIndex === null) return null;

    const start = neighbourIndex(size, gate.index, gate.dir);
    if (start < 0) return null;

    const trunk = digTrunk(rng, size, start, gate.index, stableIndex);
    if (!trunk) return null;

    const committed = new Set<number>([gate.index, stableIndex, ...trunk]);
    const paved = new Set<number>(trunk);
    const laneHouses = new Set<number>();

    growBranches(rng, size, committed, paved, laneHouses, gate.index, stableIndex);

    const cells = new Map<number, CommittedCell>();
    for (const index of committed) {
        const roads = edgeMaskFor(size, index, committed);
        if (maskCount(roads) < 1) return null;

        if (index === gate.index) {
            if (roads !== dirBit(gate.dir)) return null;
            cells.set(index, { tile: 'gate', roads });
        } else if (index === stableIndex) {
            if (roads !== dirBit(maskDirs(roads)[0])) return null;
            cells.set(index, { tile: 'stable', roads });
        } else if (laneHouses.has(index)) {
            cells.set(index, { tile: 'house', roads });
        } else {
            cells.set(index, { tile: roadTileFor(roads), roads });
        }
    }

    return {
        gateIndex: gate.index,
        gateDir: gate.dir,
        stableIndex,
        cells,
        paved,
    };
}
