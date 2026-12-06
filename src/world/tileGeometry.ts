import {
    BoxGeometry,
    BufferAttribute,
    BufferGeometry,
    Color,
    ConeGeometry,
    CylinderGeometry,
    IcosahedronGeometry,
    OctahedronGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hashCell } from './rng';
import { DIRS, maskDirs, type EdgeMask, type GridCell } from './types';

const PALETTE = {
    snow: ['#dde7f6', '#d6e1f2', '#e3ecf9'],
    road: '#8a7d71',
    roadLight: '#97897c',
    wall: ['#8d7b6a', '#82705f', '#97836f'],
    roof: '#8f4348',
    roofSnow: '#eef4ff',
    stableWood: '#6f4b2e',
    stableWoodLight: '#8a613c',
    stableRoof: '#b98a4e',
    hay: '#d9a441',
    star: '#ffe0a0',
    stone: '#7f8899',
    window: '#ffd08a',
    door: '#4a3527',
    gatePost: '#5c4433',
    gateStone: '#8d9bb0',
    gateStoneLight: '#a9b6c8',
    pine: '#2f4a3c',
    trunk: '#4b3a2a',
    mound: '#e8f0fb',
};

function colorize(geometry: BufferGeometry, hex: string, jitter = 0, salt = 0): BufferGeometry {
    const color = new Color(hex);
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
        const noise = jitter === 0 ? 1 : 1 + (hashCell(i, salt, 17) - 0.5) * jitter;
        colors[i * 3] = color.r * noise;
        colors[i * 3 + 1] = color.g * noise;
        colors[i * 3 + 2] = color.b * noise;
    }

    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    return geometry;
}

function mergeParts(parts: BufferGeometry[]): BufferGeometry {
    const normalised = parts.map((part) => {
        if (!part.index) return part;
        const flat = part.toNonIndexed();
        part.dispose();
        return flat;
    });
    const merged = mergeGeometries(normalised, false);
    for (const part of normalised) part.dispose();
    return merged ?? new BufferGeometry();
}

function slab(shade: number): BufferGeometry {
    const geometry = new BoxGeometry(0.98, 0.12, 0.98);
    geometry.translate(0, -0.06, 0);
    return colorize(geometry, PALETTE.snow[shade % PALETTE.snow.length], 0.08, shade);
}

function roadSurface(mask: EdgeMask): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const hub = new BoxGeometry(0.36, 0.02, 0.36);
    hub.translate(0, 0.01, 0);
    parts.push(colorize(hub, PALETTE.road, 0.05));

    for (const dir of DIRS) {
        if (!(mask & (1 << dir))) continue;
        const piece = new BoxGeometry(0.36, 0.02, 0.35);
        piece.translate(0, 0.012, -0.345);
        piece.rotateY((-dir * Math.PI) / 2);
        parts.push(colorize(piece, PALETTE.roadLight, 0.04, dir));
    }

    return mergeParts(parts);
}

/** Triangular prism, ridge along X, base sitting on y = 0. */
function gablePrism(width: number, depth: number, height: number): BufferGeometry {
    const w = width / 2;
    const d = depth / 2;
    const positions = new Float32Array([
        -w,
        0,
        d,
        w,
        0,
        d,
        w,
        height,
        0,
        -w,
        0,
        d,
        w,
        height,
        0,
        -w,
        height,
        0,
        w,
        0,
        -d,
        -w,
        0,
        -d,
        -w,
        height,
        0,
        w,
        0,
        -d,
        -w,
        height,
        0,
        w,
        height,
        0,
        w,
        0,
        d,
        w,
        0,
        -d,
        w,
        height,
        0,
        -w,
        0,
        -d,
        -w,
        0,
        d,
        -w,
        height,
        0,
    ]);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute(
        'uv',
        new BufferAttribute(new Float32Array((positions.length / 3) * 2), 2),
    );
    geometry.computeVertexNormals();
    return geometry;
}

/** Maps local +Z onto the given direction. */
function yawForDir(dir: number): number {
    return (((2 - dir) % 4) * Math.PI) / 2;
}

function houseTile(
    roads: EdgeMask,
    buildings: EdgeMask,
    rotation: number,
    shade: number,
): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const paired = buildings !== 0;
    const ridgeAlongZ = paired ? maskDirs(buildings)[0] % 2 === 0 : rotation % 2 === 1;

    const body = new BoxGeometry(paired ? 1 : 0.84, 0.46, 0.64);
    body.translate(0, 0.23, 0);
    parts.push(colorize(body, PALETTE.wall[shade % PALETTE.wall.length], 0.05, shade + 3));

    const roof = gablePrism(paired ? 1 : 0.98, 0.8, 0.3);
    roof.translate(0, 0.46, 0);
    parts.push(colorize(roof, PALETTE.roof, 0.04));

    const snowCap = new BoxGeometry(paired ? 1.04 : 1.02, 0.035, 0.1);
    snowCap.translate(0, 0.775, 0);
    parts.push(colorize(snowCap, PALETTE.roofSnow, 0.02));

    const chimney = new BoxGeometry(0.1, 0.24, 0.1);
    chimney.translate(0.24, 0.62, -0.12);
    parts.push(colorize(chimney, PALETTE.stone, 0.05));

    if (!paired) {
        for (const side of [-1, 1]) {
            const window = new BoxGeometry(0.16, 0.14, 0.02);
            window.translate(0, 0.3, side * 0.325);
            parts.push(colorize(window, PALETTE.window));
        }
    }

    if (roads !== 0) {
        const door = new BoxGeometry(0.2, 0.32, 0.02);
        door.translate(0, 0.16, 0.325);
        parts.push(colorize(door, PALETTE.door));
    }

    const merged = mergeParts(parts);
    const yaw = roads !== 0 ? yawForDir(maskDirs(roads)[0]) : ridgeAlongZ ? Math.PI / 2 : 0;
    merged.rotateY(yaw);
    return merged;
}

function stableTile(roads: EdgeMask, shade: number): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const dir = maskDirs(roads)[0] ?? 2;

    // Open timber shelter with a warm manger inside, so it cannot be mistaken for a house.
    const floor = new BoxGeometry(0.9, 0.06, 0.9);
    floor.translate(0, 0.03, 0);
    parts.push(colorize(floor, PALETTE.hay, 0.06, shade + 9));

    const backWall = new BoxGeometry(0.9, 0.44, 0.08);
    backWall.translate(0, 0.28, -0.41);
    parts.push(colorize(backWall, PALETTE.stableWood, 0.05, shade + 10));

    for (const side of [-1, 1]) {
        const sideWall = new BoxGeometry(0.08, 0.44, 0.9);
        sideWall.translate(side * 0.41, 0.28, 0);
        parts.push(colorize(sideWall, PALETTE.stableWoodLight, 0.05, shade + 11));
    }

    const opening = new BoxGeometry(0.34, 0.22, 0.02);
    opening.translate(0, 0.25, -0.365);
    parts.push(colorize(opening, PALETTE.window, 0.02, shade + 12));

    for (const side of [-1, 1]) {
        const post = new BoxGeometry(0.08, 0.52, 0.08);
        post.translate(side * 0.41, 0.3, 0.41);
        parts.push(colorize(post, PALETTE.stableWood, 0.05, shade + 13));
    }

    const lintel = new BoxGeometry(0.9, 0.08, 0.08);
    lintel.translate(0, 0.52, 0.41);
    parts.push(colorize(lintel, PALETTE.stableWoodLight, 0.04, shade + 14));

    const crib = new BoxGeometry(0.3, 0.1, 0.2);
    crib.translate(0, 0.11, 0.05);
    parts.push(colorize(crib, PALETTE.stableWoodLight, 0.05, shade + 15));

    const roof = gablePrism(0.98, 1.0, 0.3);
    roof.translate(0, 0.56, 0);
    parts.push(colorize(roof, PALETTE.stableRoof, 0.05, shade + 16));

    const snowCap = new BoxGeometry(1.02, 0.04, 0.12);
    snowCap.translate(0, 0.875, 0);
    parts.push(colorize(snowCap, PALETTE.roofSnow, 0.02, shade + 17));

    // The guiding star sits just above the roof so the manger reads at a glance.
    const star = new OctahedronGeometry(0.085, 0);
    star.translate(0, 0.99, 0);
    parts.push(colorize(star, PALETTE.star, 0.03, shade + 18));

    const merged = mergeParts(parts);
    merged.rotateY(yawForDir(dir));
    return merged;
}

function gateTile(roads: EdgeMask): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const inward = maskDirs(roads)[0] ?? 2;
    const outward = (inward + 2) % 4;

    for (const side of [-1, 1]) {
        const base = new BoxGeometry(0.2, 0.08, 0.2);
        base.translate(side * 0.4, 0.04, 0.4);
        parts.push(colorize(base, PALETTE.gateStoneLight, 0.04));

        const post = new BoxGeometry(0.14, 0.72, 0.14);
        post.translate(side * 0.4, 0.41, 0.4);
        parts.push(colorize(post, PALETTE.gateStone, 0.05));

        const cap = new BoxGeometry(0.2, 0.06, 0.2);
        cap.translate(side * 0.4, 0.8, 0.4);
        parts.push(colorize(cap, PALETTE.gateStoneLight, 0.03));

        for (const z of [0.32, 0.48]) {
            const lantern = new BoxGeometry(0.06, 0.08, 0.05);
            lantern.translate(side * 0.4, 0.64, z);
            parts.push(colorize(lantern, PALETTE.window));
        }
    }

    const lintel = new BoxGeometry(1.02, 0.1, 0.18);
    lintel.translate(0, 0.88, 0.4);
    parts.push(colorize(lintel, PALETTE.gatePost, 0.04));

    const roof = gablePrism(1.06, 0.4, 0.14);
    roof.translate(0, 0.93, 0.4);
    parts.push(colorize(roof, PALETTE.gateStone, 0.03));

    const snowCap = new BoxGeometry(1.08, 0.035, 0.1);
    snowCap.translate(0, 1.085, 0.4);
    parts.push(colorize(snowCap, PALETTE.roofSnow, 0.02));

    const merged = mergeParts(parts);
    merged.rotateY(yawForDir(outward));
    return merged;
}

function pineGeometry(): BufferGeometry {
    const parts = [
        colorize(new CylinderGeometry(0.04, 0.055, 0.24, 5).translate(0, 0.12, 0), PALETTE.trunk),
        colorize(new ConeGeometry(0.27, 0.5, 6).translate(0, 0.4, 0), PALETTE.pine),
        colorize(new ConeGeometry(0.19, 0.4, 6).translate(0, 0.68, 0), PALETTE.pine),
    ];
    return mergeParts(parts);
}

function moundGeometry(): BufferGeometry {
    const geometry = new IcosahedronGeometry(0.2, 0);
    geometry.scale(1, 0.45, 1);
    geometry.translate(0, 0.05, 0);
    return colorize(geometry, PALETTE.mound, 0.06);
}

export function makePineGeometry(): BufferGeometry {
    return pineGeometry();
}

export function makeMoundGeometry(): BufferGeometry {
    return moundGeometry();
}

export function buildTileGeometry(cell: GridCell, shade: number): BufferGeometry {
    const parts: BufferGeometry[] = [slab(shade)];

    if (cell.roads !== 0) parts.push(roadSurface(cell.roads));

    if (cell.tile === 'house') {
        parts.push(houseTile(cell.roads, cell.buildings, cell.rotation, shade));
    } else if (cell.tile === 'stable') {
        parts.push(stableTile(cell.roads, shade));
    } else if (cell.tile === 'gate') {
        parts.push(gateTile(cell.roads));
    }

    return mergeParts(parts);
}
