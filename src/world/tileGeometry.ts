import {
    BoxGeometry,
    BufferAttribute,
    BufferGeometry,
    ConeGeometry,
    CylinderGeometry,
    IcosahedronGeometry,
    OctahedronGeometry,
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
    // Slightly irregular top via a tapered box; keeps it low-poly but reads as stone.
    const stone = new BoxGeometry(w, h, d);
    // Taper the top a bit for a worn cobble look.
    const pos = stone.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y > 0) {
            const j = 1 - (hashCell(i, salt, 31) - 0.5) * 0.18;
            pos.setX(i, pos.getX(i) * j);
            pos.setZ(i, pos.getZ(i) * j);
        }
    }
    pos.needsUpdate = true;
    stone.computeVertexNormals();
    // Sit directly on the snow slab; keep tops low so they don't clip the avatar.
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

/**
 * Shed roof prism: rectangular base at y=0, high along the +Z edge, sloping
 * down to y=0 at the -Z edge. Side view (along X) is `\`.
 */
function shedPrism(width: number, depth: number, height: number): BufferGeometry {
    const w = width / 2;
    const d = depth / 2;
    // 5 faces (no back vertical face: the slope meets the base at -Z).
    const positions = new Float32Array([
        // front face (+Z, high edge)
        -w,
        0,
        d,
        w,
        0,
        d,
        w,
        height,
        d,
        -w,
        0,
        d,
        w,
        height,
        d,
        -w,
        height,
        d,
        // top slope (down toward -Z)
        -w,
        height,
        d,
        w,
        height,
        d,
        w,
        0,
        -d,
        -w,
        height,
        d,
        w,
        0,
        -d,
        -w,
        0,
        -d,
        // bottom
        -w,
        0,
        -d,
        w,
        0,
        -d,
        w,
        0,
        d,
        -w,
        0,
        -d,
        w,
        0,
        d,
        -w,
        0,
        d,
        // right side (+X triangle)
        w,
        0,
        d,
        w,
        0,
        -d,
        w,
        height,
        d,
        // left side (-X triangle)
        -w,
        0,
        -d,
        -w,
        0,
        d,
        -w,
        height,
        d,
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

function stableTile(roads: EdgeMask, shade: number): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const dir = maskDirs(roads)[0] ?? 2;

    // Open timber shelter with a warm manger inside, so it cannot be mistaken for a house.
    // Only the shelter (walls + roof) is chopped to the back half of the tile so the
    // manger stays visible; the hay floor and crib remain full-placement.
    const floor = new BoxGeometry(0.9, 0.06, 0.9);
    floor.translate(0, 0.03, 0);
    parts.push(colorize(floor, PALETTE.hay, 0.06, shade + 9));

    // Back wall sits between the side walls so no faces overlap at the corners.
    const backWall = new BoxGeometry(0.74, 0.44, 0.08);
    backWall.translate(0, 0.28, -0.41);
    parts.push(colorize(backWall, PALETTE.stableWood, 0.05, shade + 10));

    // Side walls run from the back wall to the front posts, at the back half.
    for (const side of [-1, 1]) {
        const sideWall = new BoxGeometry(0.08, 0.44, 0.37);
        sideWall.translate(side * 0.41, 0.28, -0.265);
        parts.push(colorize(sideWall, PALETTE.stableWoodLight, 0.05, shade + 11));
    }

    const opening = new BoxGeometry(0.34, 0.22, 0.02);
    opening.translate(0, 0.25, -0.365);
    parts.push(colorize(opening, PALETTE.window, 0.02, shade + 12));

    // Front posts sit at mid-tile under the roof's high edge; they stop at the
    // lintel instead of sharing its volume.
    for (const side of [-1, 1]) {
        const post = new BoxGeometry(0.08, 0.44, 0.08);
        post.translate(side * 0.41, 0.26, -0.04);
        parts.push(colorize(post, PALETTE.stableWood, 0.05, shade + 13));
    }

    const lintel = new BoxGeometry(0.9, 0.08, 0.08);
    lintel.translate(0, 0.52, -0.04);
    parts.push(colorize(lintel, PALETTE.stableWoodLight, 0.04, shade + 14));

    const crib = new BoxGeometry(0.3, 0.1, 0.2);
    crib.translate(0, 0.11, 0.05);
    parts.push(colorize(crib, PALETTE.stableWoodLight, 0.05, shade + 15));

    // Single-slope roof over the back half: high at the front edge (mid-tile, with a
    // small eave overhang), sloping down to the back wall. Side view reads as `\`.
    const roofFront = 0.04;
    const roofBack = -0.48;
    const roofDepth = roofFront - roofBack;
    const roofRise = 0.3;
    const roofBaseY = 0.56;
    const roofCenterZ = (roofFront + roofBack) / 2;
    const roofSlope = Math.atan2(roofRise, roofDepth);
    const roofLength = Math.hypot(roofDepth, roofRise);
    const roof = shedPrism(0.98, roofDepth, roofRise);
    roof.translate(0, roofBaseY, roofCenterZ);
    parts.push(colorize(roof, PALETTE.stableRoof, 0.05, shade + 16));

    // Snow blanket follows the roof pitch instead of sitting as a flat ridge cap.
    const snowThickness = 0.04;
    const snow = new BoxGeometry(1.0, snowThickness, roofLength * 0.94);
    snow.rotateX(-roofSlope);
    snow.translate(
        0,
        roofBaseY + roofRise / 2 + Math.cos(roofSlope) * (snowThickness / 2 + 0.002),
        roofCenterZ - Math.sin(roofSlope) * (snowThickness / 2 + 0.002),
    );
    parts.push(colorize(snow, PALETTE.roofSnow, 0.02, shade + 17));

    // The guiding star sits just above the high front edge of the roof.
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
