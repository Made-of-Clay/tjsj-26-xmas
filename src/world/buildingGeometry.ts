import { BoxGeometry, BufferAttribute, BufferGeometry, IcosahedronGeometry } from 'three';
import { mergeParts } from '../helpers/vertexGeometry';
import { BUILDING_REGIONS, type AtlasRegion } from './buildingTextures';
import { gablePrism, yawForDir } from './tileGeometry';
import { maskDirs, type EdgeMask, type GridCell } from './types';

const ATLAS_PX = 512;
const REGION_INSET_PX = 2;

type Axis = 'x' | 'y' | 'z';
/** Atlas region per dominant-normal axis; absent axes keep their existing UVs. */
type RegionMap = Partial<Record<Axis, AtlasRegion>>;

const STONE_REGIONS: RegionMap = {
    x: BUILDING_REGIONS.stone,
    y: BUILDING_REGIONS.stone,
    z: BUILDING_REGIONS.stone,
};
const PLASTER_REGIONS: RegionMap = {
    x: BUILDING_REGIONS.plaster,
    y: BUILDING_REGIONS.plaster,
    z: BUILDING_REGIONS.plaster,
};
const PLANK_REGIONS: RegionMap = {
    x: BUILDING_REGIONS.planks,
    y: BUILDING_REGIONS.planks,
    z: BUILDING_REGIONS.planks,
};
const HAY_REGIONS: RegionMap = {
    x: BUILDING_REGIONS.hay,
    y: BUILDING_REGIONS.hay,
    z: BUILDING_REGIONS.hay,
};
const BEAM_REGIONS: RegionMap = {
    x: BUILDING_REGIONS.beam,
    y: BUILDING_REGIONS.beam,
    z: BUILDING_REGIONS.beam,
};
const LANTERN_REGIONS: RegionMap = {
    x: BUILDING_REGIONS.lantern,
    y: BUILDING_REGIONS.lantern,
    z: BUILDING_REGIONS.lantern,
};

/**
 * Planar box-mapping: every vertex is projected along its dominant normal axis
 * into that axis' atlas region. Without `scale`, each face group is fitted to
 * the full region so authored patterns (timber framing, shutters) keep their
 * proportions; with `scale`, UVs count world units so texture density matches
 * across differently sized faces (stone courses, for example).
 */
export function projectUVs(
    geometry: BufferGeometry,
    regions: RegionMap,
    scale?: { u: number; v: number },
): BufferGeometry {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const span = {
        x: Math.max(box.max.x - box.min.x, 1e-4),
        y: Math.max(box.max.y - box.min.y, 1e-4),
        z: Math.max(box.max.z - box.min.z, 1e-4),
    };

    let uv = geometry.getAttribute('uv') as BufferAttribute | undefined;
    if (!uv || uv.count !== position.count) {
        uv = new BufferAttribute(new Float32Array(position.count * 2), 2);
        geometry.setAttribute('uv', uv);
    }

    for (let i = 0; i < position.count; i++) {
        const nx = Math.abs(normal.getX(i));
        const ny = Math.abs(normal.getY(i));
        const nz = Math.abs(normal.getZ(i));
        const axis: Axis = ny >= nx && ny >= nz ? 'y' : nx >= nz ? 'x' : 'z';
        const region = regions[axis];
        if (!region) continue;

        let u: number;
        let v: number;
        if (axis === 'y') {
            u = position.getX(i) - box.min.x;
            v = position.getZ(i) - box.min.z;
        } else if (axis === 'x') {
            u = position.getZ(i) - box.min.z;
            v = position.getY(i) - box.min.y;
        } else {
            u = position.getX(i) - box.min.x;
            v = position.getY(i) - box.min.y;
        }
        const spanU = axis === 'y' ? span.x : axis === 'x' ? span.z : span.x;
        const spanV = axis === 'y' ? span.z : span.y;
        const fittedU = scale ? scale.u : spanU;
        const fittedV = scale ? scale.v : spanV;
        const clampedU = Math.min(1, Math.max(0, u / fittedU));
        const clampedV = Math.min(1, Math.max(0, v / fittedV));

        const u0 = (region.x + REGION_INSET_PX) / ATLAS_PX;
        const u1 = (region.x + region.w - REGION_INSET_PX) / ATLAS_PX;
        // Canvas y grows downward; texture v grows upward.
        const v1 = 1 - (region.y + REGION_INSET_PX) / ATLAS_PX;
        const v0 = 1 - (region.y + region.h - REGION_INSET_PX) / ATLAS_PX;
        uv.setXY(i, u0 + clampedU * (u1 - u0), v0 + clampedV * (v1 - v0));
    }
    uv.needsUpdate = true;
    return geometry;
}

export interface BuildingGeometries {
    /** Walls, roof, trim — one merged, atlas-mapped geometry. */
    building: BufferGeometry;
    /** Window quads only (houses): same material, pane area is emissive. */
    windows: BufferGeometry | null;
}

/**
 * Stable tile per `concepts/stable.jpeg`: hay floor with a cleared straw bed
 * where the manger from `baby-jesus.glb` lands at the finale, plank walls
 * whose gaps leak warm lantern light, stone bases, an exposed king-post truss
 * over the open front, straw tufts at the eaves and a glowing hanging lantern.
 * Built in the canonical stable frame (opening face +Z, back wall at -Z) and
 * yawed so the opening faces the road.
 */
export function buildStableGeometries(roads: EdgeMask): BuildingGeometries {
    const parts: BufferGeometry[] = [];

    // Hay floor across the tile; the straw bed marks the manger spot.
    const floor = new BoxGeometry(0.9, 0.06, 0.9);
    floor.translate(0, 0.03, 0);
    projectUVs(floor, HAY_REGIONS);
    parts.push(floor);

    const bed = new BoxGeometry(0.34, 0.014, 0.26);
    bed.translate(0, 0.061, 0.05);
    projectUVs(bed, HAY_REGIONS);
    parts.push(bed);

    // Weathered plank walls: the back wall spans between the side walls so no
    // outer corner faces overlap coplanar (kept from the reviewed layout).
    const backWall = new BoxGeometry(0.74, 0.44, 0.08);
    backWall.translate(0, 0.28, -0.41);
    projectUVs(backWall, PLANK_REGIONS);
    parts.push(backWall);

    for (const side of [-1, 1]) {
        const sideWall = new BoxGeometry(0.08, 0.44, 0.37);
        sideWall.translate(side * 0.41, 0.28, -0.265);
        projectUVs(sideWall, PLANK_REGIONS);
        parts.push(sideWall);

        // Timber post on a stone block base; posts stop under the lintel.
        const post = new BoxGeometry(0.08, 0.44, 0.08);
        post.translate(side * 0.41, 0.26, -0.04);
        projectUVs(post, BEAM_REGIONS);
        parts.push(post);

        const postBase = new BoxGeometry(0.16, 0.1, 0.16);
        postBase.translate(side * 0.41, 0.05, -0.04);
        projectUVs(postBase, STONE_REGIONS, { u: 0.4, v: 0.4 });
        parts.push(postBase);
    }

    // Low stone course along the back wall foot.
    const baseCourse = new BoxGeometry(0.78, 0.1, 0.1);
    baseCourse.translate(0, 0.05, -0.41);
    projectUVs(baseCourse, STONE_REGIONS, { u: 1.05, v: 0.35 });
    parts.push(baseCourse);

    // Lintel, then the king-post truss filling the open gable above it.
    const lintel = new BoxGeometry(0.9, 0.08, 0.08);
    lintel.translate(0, 0.52, -0.04);
    projectUVs(lintel, BEAM_REGIONS);
    parts.push(lintel);

    const kingPost = new BoxGeometry(0.07, 0.27, 0.06);
    kingPost.translate(0, 0.695, -0.04);
    projectUVs(kingPost, BEAM_REGIONS);
    parts.push(kingPost);

    for (const side of [-1, 1]) {
        const brace = new BoxGeometry(0.44, 0.055, 0.055);
        brace.rotateZ(-side * 0.56);
        brace.translate(side * 0.185, 0.685, -0.04);
        projectUVs(brace, BEAM_REGIONS);
        parts.push(brace);
    }

    // Open shed wedge: no front fascia, so the truss and interior read from
    // the front; the snow blanket carries the visible roof mass (side = \).
    const roofFront = 0.04;
    const roofBack = -0.48;
    const roofDepth = roofFront - roofBack;
    const roofRise = 0.3;
    const roofBaseY = 0.56;
    const roofSlope = Math.atan2(roofRise, roofDepth);
    const roofLength = Math.hypot(roofDepth, roofRise);
    const roof = openShedPrism(0.98, roofDepth, roofRise);
    roof.translate(0, roofBaseY, (roofFront + roofBack) / 2);
    projectUVs(roof, { x: BUILDING_REGIONS.beam, y: BUILDING_REGIONS.roof });
    parts.push(roof);

    const snow = new BoxGeometry(1.0, 0.04, roofLength * 0.94);
    snow.rotateX(-roofSlope);
    snow.translate(
        0,
        roofBaseY + roofRise / 2 + Math.cos(roofSlope) * 0.022,
        (roofFront + roofBack) / 2 - Math.sin(roofSlope) * 0.022,
    );
    projectUVs(snow, {
        x: BUILDING_REGIONS.snow,
        y: BUILDING_REGIONS.snow,
        z: BUILDING_REGIONS.snow,
    });
    parts.push(snow);

    // Straw tufts hanging from the front roof edge.
    for (const x of [-0.3, 0.0, 0.3]) {
        const tuft = new BoxGeometry(0.13, 0.05, 0.08);
        tuft.translate(x, 0.835, 0.05);
        projectUVs(tuft, HAY_REGIONS);
        parts.push(tuft);
    }

    // Rafter tails under the front edge, like the concept's eave ends.
    for (const x of [-0.3, 0.0, 0.3]) {
        const tail = new BoxGeometry(0.07, 0.06, 0.1);
        tail.translate(x, 0.8, 0.02);
        projectUVs(tail, BEAM_REGIONS);
        parts.push(tail);
    }

    // Lantern hanging under the lintel; its glass region is emissive. It
    // clears the swaddled baby standing in the manger below (top ~0.33).
    const hanger = new BoxGeometry(0.02, 0.024, 0.02);
    hanger.translate(0, 0.468, -0.04);
    projectUVs(hanger, BEAM_REGIONS);
    parts.push(hanger);

    const lantern = new BoxGeometry(0.09, 0.11, 0.09);
    lantern.translate(0, 0.407, -0.04);
    projectUVs(lantern, LANTERN_REGIONS);
    parts.push(lantern);

    // Hay piles tucked against the walls, clear of the manger space.
    for (const pile of [
        { x: -0.28, z: -0.24, r: 0.09 },
        { x: 0.29, z: -0.28, r: 0.075 },
        { x: 0.24, z: -0.1, r: 0.055 },
    ]) {
        const geometry = new IcosahedronGeometry(pile.r, 0);
        geometry.scale(1, 0.55, 1);
        geometry.translate(pile.x, pile.r * 0.55 + 0.06, pile.z);
        projectUVs(geometry, HAY_REGIONS);
        parts.push(geometry);
    }

    const building = mergeParts(parts);
    building.rotateY(yawForDir(maskDirs(roads)[0] ?? 2));
    return { building, windows: null };
}

/**
 * Wedge roof prism: rectangular base at y=0, high along the +Z edge, sloping
 * down to y=0 at the -Z edge. Unlike a closed shed, the vertical front face
 * is left open so the truss below stays visible from the opening side.
 */
function openShedPrism(width: number, depth: number, height: number): BufferGeometry {
    const w = width / 2;
    const d = depth / 2;
    // Top slope (down toward -Z), bottom, and the two triangular ends.
    const positions = new Float32Array([
        // top slope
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

/** Textured building for a tile, or null when the tile has no building. */
export function buildBuildingGeometries(
    cell: Pick<GridCell, 'tile' | 'roads' | 'buildings' | 'rotation'>,
): BuildingGeometries | null {
    if (cell.tile === 'house') {
        return buildHouseGeometries(cell.roads, cell.buildings, cell.rotation);
    }
    if (cell.tile === 'stable') {
        return buildStableGeometries(cell.roads);
    }
    return null;
}

/**
 * House tile geometry in the style of `village-orthographic.jpeg`: a stone
 * ground floor, a jettied plaster-and-timber upper floor, a snow-blanketed
 * gabled roof with chimney and dormer, glowing shuttered windows and a plank
 * door. Built in a canonical frame — long axis +X, entrance face +Z, ridge
 * along +X — then yawed so the entrance faces the road, the long side runs
 * along a paired building, or the ridge turns with the tile's rotation.
 */
export function buildHouseGeometries(
    roads: EdgeMask,
    buildings: EdgeMask,
    rotation: number,
): BuildingGeometries {
    const paired = buildings !== 0;

    // Facade dimensions (world units).
    const stoneW = paired ? 1.0 : 0.84;
    const stoneD = 0.62;
    const stoneH = 0.26;
    const upperW = paired ? 1.0 : 0.92;
    const upperD = 0.7;
    const upperH = 0.24;
    const wallTop = stoneH + upperH;
    const roofH = 0.3;
    const roofW = upperW + 0.06;
    const roofD = upperD + 0.16;

    // Paired halves must stay flush on the shared edge, so ridge-axis gable
    // overhang is shifted wholly to the outer end. Canonical partner side:
    // north/east pairings sit at +X, south/west at -X (before the final yaw).
    const outerShift = paired ? (maskDirs(buildings)[0] < 2 ? -1 : 1) : 0;

    const parts: BufferGeometry[] = [];
    const windowParts: BufferGeometry[] = [];

    // Ground floor: rough stone courses at a shared world-scale density.
    const stone = new BoxGeometry(stoneW, stoneH, stoneD);
    stone.translate(0, stoneH / 2, 0);
    projectUVs(stone, STONE_REGIONS, { u: 1.05, v: 1.05 });
    parts.push(stone);

    // Upper floor: jettied plaster with painted timber framing.
    const upper = new BoxGeometry(upperW, upperH, upperD);
    upper.translate(0, stoneH + upperH / 2, 0);
    projectUVs(upper, {
        x: BUILDING_REGIONS.plaster,
        y: BUILDING_REGIONS.wood, // dark underside along the jetty
        z: BUILDING_REGIONS.plaster,
    });
    parts.push(upper);

    // Shingled roof gable — nearly all of it disappears under the snow.
    const roof = gablePrism(roofW, roofD, roofH);
    roof.translate(outerShift * 0.03, wallTop, 0);
    projectUVs(roof, { x: BUILDING_REGIONS.plaster, y: BUILDING_REGIONS.roof });
    parts.push(roof);

    // Snow blanket: taller and deeper than the roof so it wraps the eaves.
    const snow = gablePrism(roofW + 0.06, roofD + 0.1, roofH + 0.05);
    snow.translate(outerShift * 0.06, wallTop - 0.015, 0);
    projectUVs(snow, { x: BUILDING_REGIONS.snow, y: BUILDING_REGIONS.snow });
    parts.push(snow);

    // Stone chimney rising out of the snow ridge, capped with snow.
    const chimneyX = paired ? 0.28 : 0.22;
    const chimney = new BoxGeometry(0.1, 0.36, 0.13);
    chimney.translate(chimneyX, 0.92, 0);
    projectUVs(chimney, STONE_REGIONS, { u: 0.55, v: 0.55 });
    parts.push(chimney);

    const chimneyCap = new BoxGeometry(0.14, 0.04, 0.17);
    chimneyCap.translate(chimneyX, 1.115, 0);
    projectUVs(chimneyCap, {
        x: BUILDING_REGIONS.snow,
        y: BUILDING_REGIONS.snow,
        z: BUILDING_REGIONS.snow,
    });
    parts.push(chimneyCap);

    const groundY = stoneH / 2;
    const groundFaceZ = stoneD / 2 + 0.015;
    const upperY = stoneH + upperH / 2;
    const upperFaceZ = upperD / 2 + 0.015;

    function addDoor(cx: number, cz: number): void {
        const door = new BoxGeometry(0.17, 0.21, 0.03);
        door.translate(cx, 0.105, cz);
        projectUVs(door, {
            x: BUILDING_REGIONS.wood,
            y: BUILDING_REGIONS.wood,
            z: BUILDING_REGIONS.wood,
        });
        parts.push(door);
    }

    /** Thin shuttered-window box; the pane region glows via the emissive map. */
    function addWindow(
        cx: number,
        cy: number,
        cz: number,
        axis: 'x' | 'z' = 'z',
        size = 0.14,
    ): void {
        const depth = 0.03;
        const quad =
            axis === 'z' ? new BoxGeometry(size, size, depth) : new BoxGeometry(depth, size, size);
        quad.translate(cx, cy, cz);
        projectUVs(quad, {
            x: BUILDING_REGIONS.window,
            y: BUILDING_REGIONS.window,
            z: BUILDING_REGIONS.window,
        });
        windowParts.push(quad);
    }

    if (!paired) {
        // Entrance wall: plank door beside a ground window, two windows above.
        addDoor(0.14, groundFaceZ);
        addWindow(-0.26, groundY, groundFaceZ);
        addWindow(-0.2, upperY, upperFaceZ);
        addWindow(0.2, upperY, upperFaceZ);
        // Rear wall.
        addWindow(0, groundY, -groundFaceZ);
        addWindow(-0.2, upperY, -upperFaceZ);
        addWindow(0.2, upperY, -upperFaceZ);
        // Small windows in the plaster gable ends.
        addWindow(-(upperW / 2 + 0.015), upperY, 0, 'x', 0.11);
        addWindow(upperW / 2 + 0.015, upperY, 0, 'x', 0.11);

        // Dormer poking through the front snow slope, snow-capped.
        const dormerBody = new BoxGeometry(0.18, 0.12, 0.15);
        dormerBody.translate(0, 0.65, 0.26);
        projectUVs(dormerBody, PLASTER_REGIONS);
        parts.push(dormerBody);

        const dormerRoof = gablePrism(0.24, 0.18, 0.07);
        dormerRoof.rotateY(Math.PI / 2); // ridge points out of the slope
        dormerRoof.translate(0, 0.71, 0.27);
        // After the quarter turn the slope faces carry y, the gable ends z.
        projectUVs(dormerRoof, {
            y: BUILDING_REGIONS.snow,
            z: BUILDING_REGIONS.plaster,
        });
        parts.push(dormerRoof);

        addWindow(0, 0.66, 0.35, 'z', 0.09);
    } else {
        // Each half: two glowing windows upstairs, door + window on the long
        // faces; ends stay plain where the neighbouring half continues.
        addWindow(-0.22, upperY, upperFaceZ);
        addWindow(0.22, upperY, upperFaceZ);
        addWindow(-0.22, upperY, -upperFaceZ);
        addWindow(0.22, upperY, -upperFaceZ);
        addDoor(-0.24, groundFaceZ);
        addWindow(0.26, groundY, groundFaceZ);
        addWindow(0, groundY, -groundFaceZ);
    }

    let yaw: number;
    if (roads !== 0) {
        // Lane-end house: entrance faces the road.
        yaw = yawForDir(maskDirs(roads)[0]);
    } else if (paired) {
        // Long side runs along the pairing direction.
        yaw = maskDirs(buildings)[0] % 2 === 0 ? Math.PI / 2 : 0;
    } else {
        // Standalone cottage: cosmetic half-turn, as before.
        yaw = (rotation % 2) * (Math.PI / 2);
    }

    const building = mergeParts(parts);
    building.rotateY(yaw);
    const windows = mergeParts(windowParts);
    windows.rotateY(yaw);
    return { building, windows };
}
