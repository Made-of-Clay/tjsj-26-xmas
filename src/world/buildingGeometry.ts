import { BoxGeometry, BufferAttribute, BufferGeometry } from 'three';
import { mergeParts } from '../helpers/vertexGeometry';
import { BUILDING_REGIONS, type AtlasRegion } from './buildingTextures';
import { gablePrism, yawForDir } from './tileGeometry';
import { maskDirs, type EdgeMask } from './types';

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

export interface HouseGeometries {
    /** Walls, roof, snow, chimney, door — one merged, atlas-mapped geometry. */
    building: BufferGeometry;
    /** Window quads only: same material, but their pane area is emissive. */
    windows: BufferGeometry;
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
): HouseGeometries {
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
