import {
    BufferGeometry,
    ConeGeometry,
    CylinderGeometry,
    Group,
    IcosahedronGeometry,
    Mesh,
    MeshLambertMaterial,
    type Material,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { config } from '../config';
import { colorize, mergeParts } from '../helpers/vertexGeometry';
import { createDonkeyRig, JOSEPH, JOSEPH_MODEL, MARY, MARY_DONKEY } from '../finale/cast';
import { loadAvatarRig } from '../villager/avatarFigure';
import { createToyFigure, type ToyFigureSpec } from '../villager/toyFigure';
import { buildHouseGeometries } from '../world/buildingGeometry';
import { createBuildingMaterial } from '../world/buildingTextures';
import { buildTileGeometry, makeMoundGeometry, makePineGeometry } from '../world/tileGeometry';
import type { EdgeMask, GridCell, TileType } from '../world/types';

const PALETTE = {
    snow: '#eef4ff',
    snowShade: '#d6e1f2',
    brambleTwig: '#4b3a2a',
    brambleLeaf: '#2f4a3c',
    // Torch (replaces lamp — no lamps in Jesus' day). Kept as task kind "lamp" in code.
    post: '#5a3a24',
    cap: '#6b4a2f',
    glass: '#2a2f38', // unlit torch head / soot
    ember: '#6a3a1a',
};
export function makeSnowPileGeometry(): BufferGeometry {
    const parts = [
        new IcosahedronGeometry(0.3, 0),
        new IcosahedronGeometry(0.22, 0),
        new IcosahedronGeometry(0.17, 0),
    ];
    parts[0].scale(1, 0.55, 1);
    parts[0].translate(0, 0.1, 0);
    parts[1].translate(0.16, 0.08, 0.1);
    parts[1].scale(1, 0.6, 1);
    parts[2].translate(-0.15, 0.06, -0.08);
    parts[2].scale(1, 0.6, 1);
    return mergeParts([
        colorize(parts[0], PALETTE.snow, 0.05),
        colorize(parts[1], PALETTE.snowShade, 0.05),
        colorize(parts[2], PALETTE.snow, 0.05),
    ]);
}

export function makeBrambleGeometry(): BufferGeometry {
    // Messy brush pile: long, thin hexagonal "sticks" tossed in random-looking orientations.
    const parts: Array<ReturnType<typeof colorize>> = [];
    const sticks: Array<{
        x: number;
        z: number;
        length: number;
        radius: number;
        tiltX: number;
        tiltZ: number;
        yaw: number;
        color: string;
    }> = [
        {
            x: -0.08,
            z: 0.04,
            length: 0.42,
            radius: 0.022,
            tiltX: 1.35,
            tiltZ: 0.25,
            yaw: 0.2,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.1,
            z: -0.02,
            length: 0.38,
            radius: 0.02,
            tiltX: 1.15,
            tiltZ: -0.45,
            yaw: 1.1,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.0,
            z: -0.1,
            length: 0.34,
            radius: 0.018,
            tiltX: 1.55,
            tiltZ: 0.15,
            yaw: 2.0,
            color: PALETTE.brambleLeaf,
        },
        {
            x: -0.12,
            z: -0.06,
            length: 0.4,
            radius: 0.02,
            tiltX: 1.25,
            tiltZ: -0.2,
            yaw: 2.8,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.14,
            z: 0.08,
            length: 0.3,
            radius: 0.017,
            tiltX: 1.45,
            tiltZ: 0.55,
            yaw: 3.6,
            color: PALETTE.brambleLeaf,
        },
        {
            x: 0.02,
            z: 0.12,
            length: 0.36,
            radius: 0.019,
            tiltX: 1.05,
            tiltZ: -0.35,
            yaw: 4.2,
            color: PALETTE.brambleTwig,
        },
        {
            x: -0.04,
            z: -0.14,
            length: 0.32,
            radius: 0.018,
            tiltX: 1.6,
            tiltZ: 0.35,
            yaw: 5.1,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.07,
            z: 0.14,
            length: 0.28,
            radius: 0.016,
            tiltX: 1.3,
            tiltZ: -0.6,
            yaw: 0.7,
            color: PALETTE.brambleLeaf,
        },
        {
            x: -0.16,
            z: 0.1,
            length: 0.35,
            radius: 0.018,
            tiltX: 1.2,
            tiltZ: 0.4,
            yaw: 1.7,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.16,
            z: -0.12,
            length: 0.33,
            radius: 0.017,
            tiltX: 1.5,
            tiltZ: -0.15,
            yaw: 3.1,
            color: PALETTE.brambleTwig,
        },
        {
            x: -0.02,
            z: 0.0,
            length: 0.26,
            radius: 0.016,
            tiltX: 0.95,
            tiltZ: 0.65,
            yaw: 4.8,
            color: PALETTE.brambleLeaf,
        },
        {
            x: 0.05,
            z: -0.05,
            length: 0.39,
            radius: 0.02,
            tiltX: 1.4,
            tiltZ: -0.3,
            yaw: 5.7,
            color: PALETTE.brambleTwig,
        },
        // extra sticks (dense messy pile)
        {
            x: 0.09,
            z: 0.02,
            length: 0.37,
            radius: 0.019,
            tiltX: 1.28,
            tiltZ: 0.3,
            yaw: 0.5,
            color: PALETTE.brambleTwig,
        },
        {
            x: -0.1,
            z: -0.02,
            length: 0.31,
            radius: 0.017,
            tiltX: 1.48,
            tiltZ: -0.5,
            yaw: 1.4,
            color: PALETTE.brambleLeaf,
        },
        {
            x: 0.03,
            z: 0.09,
            length: 0.41,
            radius: 0.021,
            tiltX: 1.1,
            tiltZ: 0.2,
            yaw: 2.3,
            color: PALETTE.brambleTwig,
        },
        {
            x: -0.15,
            z: 0.02,
            length: 0.29,
            radius: 0.016,
            tiltX: 1.62,
            tiltZ: -0.25,
            yaw: 3.3,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.12,
            z: -0.08,
            length: 0.35,
            radius: 0.018,
            tiltX: 1.22,
            tiltZ: 0.45,
            yaw: 3.9,
            color: PALETTE.brambleLeaf,
        },
        {
            x: -0.03,
            z: 0.15,
            length: 0.33,
            radius: 0.017,
            tiltX: 1.38,
            tiltZ: -0.4,
            yaw: 4.5,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.18,
            z: 0.0,
            length: 0.27,
            radius: 0.015,
            tiltX: 1.52,
            tiltZ: 0.6,
            yaw: 5.4,
            color: PALETTE.brambleLeaf,
        },
        {
            x: -0.06,
            z: -0.11,
            length: 0.4,
            radius: 0.02,
            tiltX: 1.18,
            tiltZ: -0.15,
            yaw: 0.9,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.0,
            z: 0.05,
            length: 0.24,
            radius: 0.015,
            tiltX: 1.7,
            tiltZ: 0.1,
            yaw: 1.9,
            color: PALETTE.brambleLeaf,
        },
        {
            x: 0.15,
            z: 0.12,
            length: 0.34,
            radius: 0.018,
            tiltX: 1.32,
            tiltZ: -0.55,
            yaw: 2.6,
            color: PALETTE.brambleTwig,
        },
        {
            x: -0.18,
            z: -0.04,
            length: 0.36,
            radius: 0.019,
            tiltX: 1.42,
            tiltZ: 0.35,
            yaw: 3.5,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.06,
            z: -0.16,
            length: 0.3,
            radius: 0.016,
            tiltX: 1.58,
            tiltZ: -0.28,
            yaw: 4.1,
            color: PALETTE.brambleLeaf,
        },
        {
            x: -0.11,
            z: 0.13,
            length: 0.38,
            radius: 0.02,
            tiltX: 1.08,
            tiltZ: 0.5,
            yaw: 4.9,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.02,
            z: -0.03,
            length: 0.28,
            radius: 0.016,
            tiltX: 1.46,
            tiltZ: -0.65,
            yaw: 5.9,
            color: PALETTE.brambleLeaf,
        },
        {
            x: 0.13,
            z: 0.05,
            length: 0.32,
            radius: 0.017,
            tiltX: 1.24,
            tiltZ: 0.18,
            yaw: 0.35,
            color: PALETTE.brambleTwig,
        },
        {
            x: -0.07,
            z: 0.07,
            length: 0.37,
            radius: 0.019,
            tiltX: 1.34,
            tiltZ: -0.42,
            yaw: 1.55,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.04,
            z: -0.13,
            length: 0.25,
            radius: 0.015,
            tiltX: 1.66,
            tiltZ: 0.48,
            yaw: 2.15,
            color: PALETTE.brambleLeaf,
        },
        {
            x: -0.14,
            z: -0.12,
            length: 0.33,
            radius: 0.018,
            tiltX: 1.12,
            tiltZ: -0.32,
            yaw: 2.95,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.17,
            z: -0.04,
            length: 0.29,
            radius: 0.016,
            tiltX: 1.5,
            tiltZ: 0.38,
            yaw: 3.75,
            color: PALETTE.brambleLeaf,
        },
        {
            x: -0.01,
            z: -0.17,
            length: 0.35,
            radius: 0.018,
            tiltX: 1.26,
            tiltZ: -0.22,
            yaw: 4.35,
            color: PALETTE.brambleTwig,
        },
        {
            x: 0.08,
            z: 0.16,
            length: 0.31,
            radius: 0.017,
            tiltX: 1.44,
            tiltZ: 0.58,
            yaw: 5.05,
            color: PALETTE.brambleTwig,
        },
        {
            x: -0.09,
            z: 0.0,
            length: 0.27,
            radius: 0.015,
            tiltX: 1.56,
            tiltZ: -0.48,
            yaw: 5.6,
            color: PALETTE.brambleLeaf,
        },
        {
            x: 0.11,
            z: -0.14,
            length: 0.39,
            radius: 0.02,
            tiltX: 1.16,
            tiltZ: 0.12,
            yaw: 0.1,
            color: PALETTE.brambleTwig,
        },
        {
            x: -0.05,
            z: 0.11,
            length: 0.34,
            radius: 0.018,
            tiltX: 1.36,
            tiltZ: -0.58,
            yaw: 1.25,
            color: PALETTE.brambleTwig,
        },
    ];
    for (let index = 0; index < sticks.length; index++) {
        const stick = sticks[index];
        const hex = new CylinderGeometry(stick.radius * 0.65, stick.radius, stick.length, 6);
        // Base at ground, then tip/roll/yaw into a tossed pile.
        hex.translate(0, stick.length / 2, 0);
        hex.rotateX(stick.tiltX);
        hex.rotateZ(stick.tiltZ);
        hex.rotateY(stick.yaw);
        hex.translate(stick.x, 0, stick.z);
        parts.push(colorize(hex, stick.color, 0.1, index));
    }
    return mergeParts(parts);
}

/** Uniform size factor for torches so they read as handheld stakes, not lampposts. */
export const TORCH_SCALE = 0.5;

export function makeTorchBodyGeometry(): BufferGeometry {
    // Wooden stake, wrap and base: these stay dark when the torch is lit.
    const post = new CylinderGeometry(0.03, 0.05, 0.78, 6);
    post.translate(0, 0.39, 0);
    const wrap = new CylinderGeometry(0.055, 0.045, 0.1, 6);
    wrap.translate(0, 0.72, 0);
    const base = new CylinderGeometry(0.08, 0.11, 0.05, 6);
    base.translate(0, 0.025, 0);
    return mergeParts([
        colorize(post, PALETTE.post),
        colorize(wrap, PALETTE.cap),
        colorize(base, PALETTE.post),
    ]);
}

export function makeTorchHeadGeometry(): BufferGeometry {
    // Separate mesh so only the flame head receives the TSL flame material.
    const { radius, height, baseY } = config.vfx.flame;
    const head = new ConeGeometry(radius, height, 6);
    head.translate(0, baseY + height / 2, 0);
    return colorize(head, PALETTE.ember);
}

/** Bearded innkeeper (player avatar), per `player-avatar.jpg`. Shared by game and preview. */
export const PLAYER_FIGURE_SPEC: ToyFigureSpec = {
    robe: '#6d4b3a',
    trim: '#8c3f3f',
    apron: '#e8dcc6',
    skin: '#e6b189',
    hair: '#5a4636',
    hat: '#3f4d63',
    beard: '#d8dde6',
    seed: 3,
    scale: 0.8,
};

/** Default material for standalone previews; game code passes its own material. */
export function createVertexColorMaterial(): Material {
    return new MeshLambertMaterial({ vertexColors: true });
}

export interface TileModelSpec {
    tile: TileType;
    roads: EdgeMask;
    buildings?: EdgeMask;
    rotation?: number;
    shade?: number;
}

function tileCell(spec: TileModelSpec): GridCell {
    return {
        x: 0,
        z: 0,
        tile: spec.tile,
        roads: spec.roads,
        buildings: spec.buildings ?? 0,
        rotation: spec.rotation ?? 0,
        surface: spec.tile === 'field' ? 'snow' : 'path',
        walkable: true,
        building: false,
    };
}

export interface TileGeometries {
    /** Snow slab, roads, stable/gate — vertex-coloured. */
    base: BufferGeometry;
    /** House walls/roof — atlas-textured (null for non-house tiles). */
    building: BufferGeometry | null;
    /** House window quads — pane area is emissive (null otherwise). */
    windows: BufferGeometry | null;
}

export function makeTileGeometries(spec: TileModelSpec): TileGeometries {
    const cell = tileCell(spec);
    const base = buildTileGeometry(cell, spec.shade ?? 0);
    if (spec.tile !== 'house') return { base, building: null, windows: null };
    const house = buildHouseGeometries(spec.roads, spec.buildings ?? 0, spec.rotation ?? 0);
    return { base, building: house.building, windows: house.windows };
}

export function buildTileModel(
    spec: TileModelSpec & { name?: string; material?: Material },
): Group {
    const group = new Group();
    group.name = spec.name ?? spec.tile;
    const { base, building, windows } = makeTileGeometries(spec);
    const mesh = new Mesh(base, spec.material ?? createVertexColorMaterial());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (building && windows) {
        const material = createBuildingMaterial();
        const buildingMesh = new Mesh(building, material);
        buildingMesh.castShadow = true;
        buildingMesh.receiveShadow = true;
        const windowMesh = new Mesh(windows, material);
        buildingMesh.add(windowMesh);
        mesh.add(buildingMesh);
    }
    return group;
}

export type PropModelKind = 'pine' | 'mound';

export function makePropGeometry(kind: PropModelKind): BufferGeometry {
    return kind === 'pine' ? makePineGeometry() : makeMoundGeometry();
}

export function buildPropModel(
    kind: PropModelKind,
    material: Material = createVertexColorMaterial(),
): Group {
    const group = new Group();
    group.name = kind;
    const mesh = new Mesh(makePropGeometry(kind), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
}

export interface TaskGeometries {
    snow: BufferGeometry;
    bramble: BufferGeometry;
    torchBody: BufferGeometry;
    torchHead: BufferGeometry;
}

export function makeTaskGeometries(): TaskGeometries {
    return {
        snow: makeSnowPileGeometry(),
        bramble: makeBrambleGeometry(),
        torchBody: makeTorchBodyGeometry(),
        torchHead: makeTorchHeadGeometry(),
    };
}

export type TaskModelKind = 'snow' | 'bramble' | 'torch';

export interface TaskModelParams {
    kind: TaskModelKind;
    geometries?: TaskGeometries;
    material?: Material;
    headMaterial?: Material;
    id?: string;
    yaw?: number;
    scale?: number;
}

export interface TaskModelResult {
    group: Group;
    /** Torch head only: caller can swap in the lit flame material. */
    head?: Mesh;
}

/** Builds a single task visual. World placement/picking stays with the caller. */
export function buildTaskModel(params: TaskModelParams): TaskModelResult {
    const geometries = params.geometries ?? makeTaskGeometries();
    const material = params.material ?? createVertexColorMaterial();
    const group = new Group();
    group.name = params.id ?? params.kind;
    group.rotation.y = params.yaw ?? 0;
    group.scale.setScalar((params.scale ?? 1) * (params.kind === 'torch' ? TORCH_SCALE : 1));

    if (params.kind === 'torch') {
        const body = new Mesh(geometries.torchBody, material);
        body.name = params.id ? `${params.id}-torch-body` : 'torch-body';
        body.castShadow = true;
        const head = new Mesh(geometries.torchHead, params.headMaterial ?? material);
        head.name = params.id ? `${params.id}-torch` : 'torch-head';
        head.castShadow = true;
        group.add(body, head);
        return { group, head };
    }

    const mesh = new Mesh(params.kind === 'snow' ? geometries.snow : geometries.bramble, material);
    mesh.castShadow = true;
    group.add(mesh);
    return { group };
}

export type FigureModelKind =
    | 'player-toy'
    | 'player-avatar'
    | 'mary'
    | 'joseph'
    | 'donkey'
    | 'mary-donkey'
    | 'joseph-glb'
    | 'baby';

/** Avatar loads async; all other figures build synchronously. */
export type ModelBuildResult = Group | Promise<Group>;

const BABY_MODEL_URL = '/models/baby-jesus.glb';

async function loadBabyModel(): Promise<Group> {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(BABY_MODEL_URL);
    const model = new Group();
    model.add(gltf.scene);
    return model;
}

function nameVisual(visual: Group, kind: FigureModelKind): Group {
    visual.name = kind;
    return visual;
}

export function buildFigureModel(kind: FigureModelKind): ModelBuildResult {
    switch (kind) {
        case 'player-toy':
            return nameVisual(createToyFigure(PLAYER_FIGURE_SPEC).visual, kind);
        case 'player-avatar':
            return loadAvatarRig().then((rig) => nameVisual(rig.visual, kind));
        case 'mary':
            return nameVisual(createToyFigure(MARY).visual, kind);
        case 'joseph':
            return nameVisual(createToyFigure(JOSEPH).visual, kind);
        case 'donkey':
            return nameVisual(createDonkeyRig().visual, kind);
        case 'mary-donkey':
            return loadAvatarRig(MARY_DONKEY.url, { fitHeight: MARY_DONKEY.fitHeight }).then(
                (rig) => nameVisual(rig.visual, kind),
            );
        case 'joseph-glb':
            return loadAvatarRig(JOSEPH_MODEL.url, {
                fitHeight: JOSEPH_MODEL.fitHeight,
                armSwingScale: JOSEPH_MODEL.armSwingScale,
                lantern: JOSEPH_MODEL.lantern,
            }).then((rig) => nameVisual(rig.visual, kind));
        case 'baby':
            return loadBabyModel().then((model) => nameVisual(model, kind));
    }
}
