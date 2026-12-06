import { config } from '../config';
import {
    DIRS,
    dirBit,
    maskHas,
    OPPOSITE_DIR,
    type Dir,
    type EdgeMask,
    type TileType,
} from './types';

export type Socket = 'field' | 'road' | 'building';

export interface TileVariant {
    id: number;
    type: TileType;
    roads: EdgeMask;
    buildings: EdgeMask;
    /** Cosmetic, 0-3 quarter turns. */
    rotation: number;
    weight: number;
}

export interface TileSet {
    variants: TileVariant[];
    /** compat[dir][variant] = variant ids accepted on that side. */
    compat: number[][][];
}

interface VariantSpec {
    type: TileType;
    roads: EdgeMask;
    buildings: EdgeMask;
    rotation: number;
}

const N = dirBit(0);
const E = dirBit(1);
const S = dirBit(2);
const W = dirBit(3);

const SPECS: VariantSpec[] = [
    { type: 'field', roads: 0, buildings: 0, rotation: 0 },
    // Standalone cottages, four cosmetic turns.
    ...[0, 1, 2, 3].map((rotation) => ({
        type: 'house' as const,
        roads: 0,
        buildings: 0,
        rotation,
    })),
    // Half of a paired, two-cell building.
    ...DIRS.map((dir) => ({
        type: 'house' as const,
        roads: 0,
        buildings: dirBit(dir),
        rotation: 0,
    })),
    // House at the end of a lane: one road edge.
    ...DIRS.map((dir) => ({
        type: 'house' as const,
        roads: dirBit(dir),
        buildings: 0,
        rotation: 0,
    })),
    { type: 'road-straight', roads: N | S, buildings: 0, rotation: 0 },
    { type: 'road-straight', roads: E | W, buildings: 0, rotation: 0 },
    ...DIRS.map((dir) => ({
        type: 'road-corner' as const,
        roads: dirBit(dir) | dirBit(((dir + 1) % 4) as Dir),
        buildings: 0,
        rotation: 0,
    })),
    ...DIRS.map((dir) => ({
        type: 'road-t' as const,
        roads: dirBit(dir) | dirBit(((dir + 1) % 4) as Dir) | dirBit(((dir + 2) % 4) as Dir),
        buildings: 0,
        rotation: 0,
    })),
    { type: 'road-cross', roads: N | E | S | W, buildings: 0, rotation: 0 },
    ...DIRS.map((dir) => ({
        type: 'stable' as const,
        roads: dirBit(dir),
        buildings: 0,
        rotation: 0,
    })),
    ...DIRS.map((dir) => ({
        type: 'gate' as const,
        roads: dirBit(dir),
        buildings: 0,
        rotation: 0,
    })),
];

/** A variant may only be chosen freely if it is not reserved for pinned placement. */
export function isFreeVariant(spec: { type: TileType; roads: EdgeMask }): boolean {
    if (config.wfc.weights[spec.type] <= 0) return false;
    if (spec.type === 'house' && spec.roads !== 0) return false;
    return true;
}

export function socketAt(variant: { roads: EdgeMask; buildings: EdgeMask }, dir: Dir): Socket {
    if (maskHas(variant.roads, dir)) return 'road';
    if (maskHas(variant.buildings, dir)) return 'building';
    return 'field';
}

export function buildTileSet(): TileSet {
    const freeCounts = new Map<TileType, number>();
    for (const spec of SPECS) {
        if (!isFreeVariant(spec)) continue;
        freeCounts.set(spec.type, (freeCounts.get(spec.type) ?? 0) + 1);
    }

    const variants: TileVariant[] = SPECS.map((spec, id) => {
        const free = isFreeVariant(spec);
        const weight = free ? config.wfc.weights[spec.type] / (freeCounts.get(spec.type) ?? 1) : 0;
        return { id, ...spec, weight };
    });

    const compat: number[][][] = DIRS.map((dir) => {
        return variants.map((variant) => {
            const socket = socketAt(variant, dir);
            return variants
                .filter((other) => socketAt(other, OPPOSITE_DIR[dir]) === socket)
                .map((other) => other.id);
        });
    });

    return { variants, compat };
}

export function findVariant(tileSet: TileSet, spec: VariantSpec): TileVariant {
    const found = tileSet.variants.find(
        (variant) =>
            variant.type === spec.type &&
            variant.roads === spec.roads &&
            variant.buildings === spec.buildings &&
            variant.rotation === spec.rotation,
    );
    if (!found) {
        throw new Error(
            `[tiles] no variant for ${spec.type} roads=${spec.roads} buildings=${spec.buildings}`,
        );
    }
    return found;
}
