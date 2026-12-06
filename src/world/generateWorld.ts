import { config } from '../config';
import { findRoadPath, neighbourIndex } from './grid';
import { buildRoadNetwork, type RoadNetwork } from './roadNetwork';
import { createRng } from './rng';
import { buildTileSet, findVariant, type TileSet } from './tiles';
import { DIRS, isPathTile, maskHas, type GridCell, type Vec2, type WorldGrid } from './types';
import { solveWfc } from './wfc';

const MAX_ATTEMPTS = 60;

function derivedSeed(seed: number, attempt: number): number {
    return (seed + Math.imul(attempt, 0x9e3779b1)) >>> 0;
}

/** Cells next to a paved cell may become a cottage; everything else stays field. */
function buildableCells(roadNetwork: RoadNetwork, size: number): Set<number> {
    const buildable = new Set<number>();
    for (const index of roadNetwork.paved) {
        for (const dir of DIRS) {
            const neighbour = neighbourIndex(size, index, dir);
            if (neighbour < 0 || roadNetwork.cells.has(neighbour)) continue;
            buildable.add(neighbour);
        }
    }
    return buildable;
}

function buildInitialDomains(
    tileSet: TileSet,
    roadNetwork: RoadNetwork,
    size: number,
): Uint8Array | null {
    const variantCount = tileSet.variants.length;
    const domain = new Uint8Array(size * size * variantCount);
    const free = tileSet.variants.filter((variant) => variant.weight > 0);
    const fieldOnly = free.filter((variant) => variant.type === 'field');
    const buildablePool = free.filter(
        (variant) => variant.type === 'field' || (variant.type === 'house' && variant.roads === 0),
    );
    const buildable = buildableCells(roadNetwork, size);

    for (let index = 0; index < size * size; index++) {
        const base = index * variantCount;
        const pinned = roadNetwork.cells.get(index);
        const open = DIRS.filter((dir) => neighbourIndex(size, index, dir) >= 0);
        const fitsOnMap = (variant: { roads: number; buildings: number }): boolean =>
            DIRS.every(
                (dir) =>
                    (!maskHas(variant.roads, dir) && !maskHas(variant.buildings, dir)) ||
                    open.includes(dir),
            );

        if (pinned) {
            const variant = findVariant(tileSet, {
                type: pinned.tile,
                roads: pinned.roads,
                buildings: 0,
                rotation: 0,
            });
            if (!fitsOnMap(variant)) return null;
            domain[base + variant.id] = 1;
            continue;
        }

        const pool = (buildable.has(index) ? buildablePool : fieldOnly).filter(fitsOnMap);
        if (pool.length === 0) return null;
        for (const variant of pool) domain[base + variant.id] = 1;
    }

    return domain;
}

function toVec2(index: number, size: number): Vec2 {
    return { x: index % size, z: Math.floor(index / size) };
}

function assembleWorld(
    seed: number,
    size: number,
    tileSize: number,
    assignment: Int16Array,
    tileSet: TileSet,
    roadNetwork: RoadNetwork,
): WorldGrid | null {
    const cells: GridCell[] = [];

    for (let index = 0; index < size * size; index++) {
        const variant = tileSet.variants[assignment[index]];
        if (!variant) return null;
        const building = variant.type === 'house' || variant.type === 'stable';
        cells.push({
            x: index % size,
            z: Math.floor(index / size),
            tile: variant.type,
            roads: variant.roads,
            buildings: variant.buildings,
            rotation: variant.rotation,
            surface: isPathTile(variant.type) ? 'path' : 'snow',
            walkable: !building,
            building,
        });
    }

    const gate = toVec2(roadNetwork.gateIndex, size);
    const stable = toVec2(roadNetwork.stableIndex, size);
    const world: WorldGrid = {
        seed,
        size,
        tileSize,
        cells,
        gate,
        gateDir: roadNetwork.gateDir,
        stable,
        trunk: [],
    };

    const trunk = findRoadPath(world, gate, stable);
    if (!trunk || trunk.length < 2) return null;

    world.trunk = trunk.map((cell) => ({ x: cell.x, z: cell.z }));
    return world;
}

export function generateWorld(requestedSeed: number): WorldGrid {
    const size = config.world.size;
    const tileSet = buildTileSet();

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const seed = derivedSeed(requestedSeed, attempt);
        const rng = createRng(seed);
        const roadNetwork = buildRoadNetwork(rng, size);
        if (!roadNetwork) continue;

        const initial = buildInitialDomains(tileSet, roadNetwork, size);
        if (!initial) continue;
        const solution = solveWfc(
            { width: size, height: size, tileSet, initial },
            rng,
            config.wfc.maxBacktracks,
        );
        if (!solution) continue;

        const world = assembleWorld(
            seed,
            size,
            config.world.tileSize,
            solution.variants,
            tileSet,
            roadNetwork,
        );
        if (world) return world;
    }

    throw new Error(`[world] could not generate a valid town for seed ${requestedSeed}`);
}
