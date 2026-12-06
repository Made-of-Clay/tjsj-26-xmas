export type TileType =
    | 'field'
    | 'house'
    | 'road-straight'
    | 'road-corner'
    | 'road-t'
    | 'road-cross'
    | 'stable'
    | 'gate';

export type Dir = 0 | 1 | 2 | 3;

/** Bitmask of directions. Bit 0 = north, 1 = east, 2 = south, 3 = west. */
export type EdgeMask = number;

export interface Vec2 {
    x: number;
    z: number;
}

export type Surface = 'snow' | 'path';

export interface GridCell {
    x: number;
    z: number;
    tile: TileType;
    roads: EdgeMask;
    /** Edges shared with the other half of a paired building. */
    buildings: EdgeMask;
    rotation: number;
    surface: Surface;
    walkable: boolean;
    building: boolean;
}

/**
 * The single world description every later step consumes.
 * Pure data: no three.js types, no rendering knowledge.
 */
export interface WorldGrid {
    /** Effective seed used to build this world (may differ from the requested one). */
    seed: number;
    size: number;
    tileSize: number;
    /** Row-major, index = z * size + x. */
    cells: GridCell[];
    gate: Vec2;
    /** Inward-facing road direction of the gate tile. */
    gateDir: Dir;
    stable: Vec2;
    /** Unique road path gate -> stable, inclusive. */
    trunk: Vec2[];
}

export const DIRS: readonly Dir[] = [0, 1, 2, 3];

export const OPPOSITE_DIR: Record<Dir, Dir> = { 0: 2, 1: 3, 2: 0, 3: 1 };

export const DIR_OFFSET: Record<Dir, Vec2> = {
    0: { x: 0, z: -1 },
    1: { x: 1, z: 0 },
    2: { x: 0, z: 1 },
    3: { x: -1, z: 0 },
};

export function dirBit(dir: Dir): EdgeMask {
    return 1 << dir;
}

export function maskHas(mask: EdgeMask, dir: Dir): boolean {
    return (mask & (1 << dir)) !== 0;
}

export function maskDirs(mask: EdgeMask): Dir[] {
    return DIRS.filter((dir) => maskHas(mask, dir));
}

export function maskCount(mask: EdgeMask): number {
    let count = 0;
    for (const dir of DIRS) {
        if (maskHas(mask, dir)) count++;
    }
    return count;
}

export function rotateMask(mask: EdgeMask, steps: number): EdgeMask {
    const shift = ((steps % 4) + 4) % 4;
    let result = 0;
    for (const dir of DIRS) {
        if (!maskHas(mask, dir)) continue;
        const rotated = ((dir + shift) % 4) as Dir;
        result |= dirBit(rotated);
    }
    return result;
}

export function isPathTile(tile: TileType): boolean {
    return tile.startsWith('road-') || tile === 'gate';
}
