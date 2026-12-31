import {
    BoxGeometry,
    BufferAttribute,
    BufferGeometry,
    ConeGeometry,
    CylinderGeometry,
    ExtrudeGeometry,
    IcosahedronGeometry,
    Shape,
} from 'three';
import { colorize, mergeParts } from '../helpers/vertexGeometry';
import { hashCell } from './rng';
import { DIRS, maskDirs, type EdgeMask, type GridCell } from './types';

const PALETTE = {
    snow: ['#dde7f6', '#d6e1f2', '#e3ecf9'],
    road: '#8a7d71',
    roadLight: '#97897c',
    // 1st-century cobblestone: warm limestone/sandstone mix with dusty mortar.
    cobble: ['#9a8f82', '#8f8578', '#a79a8a', '#7f766c', '#b1a596'],
    mortar: '#6f665d',
    roofSnow: '#eef4ff',
    star: '#ffe0a0',
    window: '#ffd08a',
    gatePost: '#5c4433',
    gateStone: '#8d9bb0',
    gateStoneLight: '#a9b6c8',
    pine: '#2f4a3c',
    trunk: '#4b3a2a',
    mound: '#e8f0fb',
};

function slab(shade: number): BufferGeometry {
    const geometry = new BoxGeometry(0.98, 0.12, 0.98);
    geometry.translate(0, -0.06, 0);
    return colorize(geometry, PALETTE.snow[shade % PALETTE.snow.length], 0.08, shade);
}

function cobbleStone(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    shade: number,
    salt: number,
): BufferGeometry {
    // Squat rectangular cobble; sits on the snow slab and stays low.
    const stone = new BoxGeometry(w, h, d);
    stone.translate(x, 0.002 + h / 2, z);
    const tint = PALETTE.cobble[shade % PALETTE.cobble.length];
    return colorize(stone, tint, 0.12, salt);
}

function addCobbleStrip(
    parts: BufferGeometry[],
    cx: number,
    cz: number,
    length: number,
    width: number,
    alongZ: boolean,
    salt: number,
): void {
    // No mortar bed: snow shows through the gaps between stones.
    const cols = 2;
    const rows = Math.max(2, Math.round(length / 0.18));
    const stoneW = (width - 0.1 - (cols - 1) * 0.05) / cols;
    const stoneD = (length - 0.08 - (rows - 1) * 0.045) / rows;

    for (let row = 0; row < rows; row++) {
        const stagger = row % 2 === 0 ? 0 : alongZ ? stoneW * 0.16 : stoneD * 0.16;
        for (let col = 0; col < cols; col++) {
            const jx = (hashCell(row, col, salt + 1) - 0.5) * 0.02;
            const jz = (hashCell(row, col, salt + 2) - 0.5) * 0.018;
            const jw = 1 + (hashCell(row, col, salt + 3) - 0.5) * 0.12;
            const jd = 1 + (hashCell(row, col, salt + 4) - 0.5) * 0.12;
            const h = 0.012 + hashCell(row, col, salt + 5) * 0.01;
            const shade = Math.floor(hashCell(row, col, salt + 6) * PALETTE.cobble.length);

            const localX =
                -width / 2 +
                0.05 +
                stoneW / 2 +
                col * (stoneW + 0.05) +
                (alongZ ? stagger * (col === 0 ? 1 : -1) : 0);
            const localZ =
                -length / 2 +
                0.04 +
                stoneD / 2 +
                row * (stoneD + 0.045) +
                (alongZ ? 0 : stagger * (col === 0 ? 1 : -1));

            const wx = alongZ ? cx + localX + jx : cx + localZ + jz;
            const wz = alongZ ? cz + localZ + jz : cz + localX + jx;
            const ww = alongZ ? stoneW * jw : stoneD * jd;
            const wd = alongZ ? stoneD * jd : stoneW * jw;

            parts.push(cobbleStone(wx, wz, ww, wd, h, shade, salt + row * 7 + col * 13));
        }
    }
}

function roadSurface(mask: EdgeMask): BufferGeometry {
    const parts: BufferGeometry[] = [];

    // Cobbles only (no solid road bed) so the snow slab shows between stones.
    addCobbleStrip(parts, 0, 0, 0.36, 0.36, true, 100 + mask * 17);

    for (const dir of DIRS) {
        if (!(mask & (1 << dir))) continue;
        const armLength = 0.31;
        const armCenterOffset = 0.19 + armLength / 2;
        const salt = 200 + dir * 37 + mask * 11;
        if (dir === 0) addCobbleStrip(parts, 0, -armCenterOffset, armLength, 0.36, true, salt);
        else if (dir === 2) addCobbleStrip(parts, 0, armCenterOffset, armLength, 0.36, true, salt);
        else if (dir === 1) addCobbleStrip(parts, armCenterOffset, 0, armLength, 0.36, false, salt);
        else addCobbleStrip(parts, -armCenterOffset, 0, armLength, 0.36, false, salt);
    }

    return mergeParts(parts);
}

/** Triangular prism, ridge along X, base sitting on y = 0. */
export function gablePrism(width: number, depth: number, height: number): BufferGeometry {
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

/** Maps local +Z onto the given direction. Shared with the building builders. */
export function yawForDir(dir: number): number {
    return (((2 - dir) % 4) * Math.PI) / 2;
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

export function makeStarGeometry(radius = 0.105, depth = 0.028): BufferGeometry {
    const outer = radius;
    const inner = radius * 0.45;
    const shape = new Shape();
    // 5-point star in the XY plane (upright, classic Bethlehem/star-on-top orientation).
    for (let i = 0; i < 10; i++) {
        const angle = Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? outer : inner;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
    }
    shape.closePath();

    const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    // Center the extrusion on Z and face the fixed isometric camera.
    geometry.translate(0, 0, -depth / 2);
    geometry.rotateY(Math.PI / 4);
    geometry.computeVertexNormals();
    return geometry;
}


export function makePineGeometry(): BufferGeometry {
    return pineGeometry();
}

export function makeMoundGeometry(): BufferGeometry {
    return moundGeometry();
}

export function buildTileGeometry(
    cell: Pick<GridCell, 'tile' | 'roads'>,
    shade: number,
): BufferGeometry {
    const parts: BufferGeometry[] = [slab(shade)];

    if (cell.roads !== 0) parts.push(roadSurface(cell.roads));

    // Houses and stables are separate textured geometry: see
    // buildingGeometry.ts (the tile base stays vertex-coloured). The stable's
    // star is added as a separate emissive mesh by renderWorld (so finale can
    // illuminate it without an overlay cube).
    if (cell.tile === 'gate') {
        parts.push(gateTile(cell.roads));
    }

    return mergeParts(parts);
}
