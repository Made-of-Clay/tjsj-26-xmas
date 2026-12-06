import {
    BoxGeometry,
    BufferAttribute,
    BufferGeometry,
    Color,
    ConeGeometry,
    CylinderGeometry,
    IcosahedronGeometry,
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
    stone: '#7f8899',
    window: '#ffd08a',
    door: '#4a3527',
    gatePost: '#5c4433',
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

    const body = new BoxGeometry(0.9, 0.5, 0.9);
    body.translate(0, 0.25, 0);
    parts.push(colorize(body, PALETTE.wall[shade % PALETTE.wall.length], 0.05, shade + 9));

    const roof = gablePrism(0.98, 1.0, 0.32);
    roof.translate(0, 0.5, 0);
    parts.push(colorize(roof, PALETTE.roof, 0.04));

    const door = new BoxGeometry(0.42, 0.36, 0.03);
    door.translate(0, 0.18, 0.45);
    parts.push(colorize(door, PALETTE.door));

    const window = new BoxGeometry(0.14, 0.14, 0.03);
    window.translate(-0.28, 0.34, 0.45);
    parts.push(colorize(window, PALETTE.window));

    const merged = mergeParts(parts);
    merged.rotateY(yawForDir(dir));
    return merged;
}

function gateTile(roads: EdgeMask): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const inward = maskDirs(roads)[0] ?? 2;
    const outward = (inward + 2) % 4;

    for (const side of [-1, 1]) {
        const post = new BoxGeometry(0.12, 0.74, 0.12);
        post.translate(side * 0.34, 0.37, 0.4);
        parts.push(colorize(post, PALETTE.gatePost, 0.05));
    }

    const lintel = new BoxGeometry(0.92, 0.12, 0.16);
    lintel.translate(0, 0.74, 0.4);
    parts.push(colorize(lintel, PALETTE.gatePost, 0.04));

    const roof = gablePrism(1.0, 0.34, 0.16);
    roof.translate(0, 0.8, 0.4);
    parts.push(colorize(roof, PALETTE.roof, 0.03));

    const merged = mergeParts(parts);
    merged.rotateY(yawForDir(outward));
    return merged;
}

function pineGeometry(): BufferGeometry {
    const parts = [
        colorize(new CylinderGeometry(0.035, 0.05, 0.22, 5).translate(0, 0.11, 0), PALETTE.trunk),
        colorize(new ConeGeometry(0.22, 0.42, 6).translate(0, 0.34, 0), PALETTE.pine),
        colorize(new ConeGeometry(0.16, 0.34, 6).translate(0, 0.56, 0), PALETTE.pine),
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
