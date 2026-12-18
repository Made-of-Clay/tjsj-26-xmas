import { config } from '../config';
import { createRng, hashCell } from '../world/rng';
import { isPathTile, type WorldGrid } from '../world/types';
import type { Task, TaskKind } from './types';

/** Salt so task scatter differs from world props on the same seed. */
const SCATTER_SALT = 4242;
/** Must match renderWorld's prop placement so tasks don't land on trees/mounds. */
const PROP_SALT = 991;
const PROP_ROLL_MAX = 0.34;

interface Candidate {
    x: number;
    z: number;
}

function hasRoadNeighbour(world: WorldGrid, x: number, z: number): boolean {
    for (const [dx, dz] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
    ] as const) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= world.size || nz >= world.size) continue;
        if (isPathTile(world.cells[nz * world.size + nx].tile)) return true;
    }
    return false;
}

function hasFieldProp(world: WorldGrid, x: number, z: number): boolean {
    // renderWorld places a pine/mound on field tiles when this roll passes.
    return hashCell(x, z, world.seed + PROP_SALT) <= PROP_ROLL_MAX;
}

/** Placement rules: snow near roads (not on trees/buildings), brambles off-road, lamps beside roads. */
function collectCandidates(world: WorldGrid, kind: TaskKind): Candidate[] {
    const spots: Candidate[] = [];
    for (const cell of world.cells) {
        if (!cell.walkable || cell.building) continue;
        if (cell.tile === 'gate' || cell.tile === 'stable') continue; // keep spawn/arrival clear

        const onRoad = isPathTile(cell.tile);
        const nearRoad = hasRoadNeighbour(world, cell.x, cell.z);
        if (kind === 'snow') {
            // Keep snow visible/actionable near roads, never on decorative field props.
            if (onRoad) {
                spots.push({ x: cell.x, z: cell.z });
            } else if (cell.tile === 'field' && nearRoad && !hasFieldProp(world, cell.x, cell.z)) {
                spots.push({ x: cell.x, z: cell.z });
            }
        } else if (kind === 'bramble') {
            if (!onRoad && !hasFieldProp(world, cell.x, cell.z)) {
                spots.push({ x: cell.x, z: cell.z });
            }
        } else if (!onRoad && nearRoad && !hasFieldProp(world, cell.x, cell.z)) {
            // Lamps stand beside a road, never on it and never on a tree/mound tile.
            spots.push({ x: cell.x, z: cell.z });
        }
    }
    return spots;
}

/** Seeded scatter, deterministic per world seed (survives dev-GUI rerolls). */
export function scatterTasks(world: WorldGrid): Task[] {
    const rng = createRng(world.seed + SCATTER_SALT);
    const occupied = new Set<string>();
    const tasks: Task[] = [];

    // Lamps and brambles claim field cells first so snow fills whatever remains.
    const plan: Array<{ kind: TaskKind; count: number }> = [
        { kind: 'lamp', count: config.tasks.lamps },
        { kind: 'bramble', count: config.tasks.brambles },
        { kind: 'snow', count: config.tasks.snowPiles },
    ];

    for (const { kind, count } of plan) {
        const spots = collectCandidates(world, kind).filter((spot) => {
            if (occupied.has(`${spot.x},${spot.z}`)) return false;
            // Lamps must be beside a road (defensive; collectCandidates already enforces).
            return kind !== 'lamp' || hasRoadNeighbour(world, spot.x, spot.z);
        });
        for (const spot of rng.shuffled(spots).slice(0, count)) {
            occupied.add(`${spot.x},${spot.z}`);
            tasks.push({
                id: `${kind}-${tasks.length}`,
                kind,
                cell: { x: spot.x, z: spot.z },
                yaw: rng.range(0, Math.PI * 2),
                scale: rng.range(0.85, 1.2),
                state: 'pending',
            });
        }
    }

    return tasks;
}
