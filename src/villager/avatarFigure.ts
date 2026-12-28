import {
    BufferAttribute,
    BufferGeometry,
    DoubleSide,
    Group,
    Mesh,
    MeshLambertMaterial,
    MeshStandardMaterial,
    PointLight,
    Vector3,
    type Material,
    type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeParts } from '../helpers/vertexGeometry';
import type { ToyFigureRig } from './toyFigure';

/** Modelled avatar is authored 1 m tall; toy figures sit around 0.46. */
export const AVATAR_SCALE = 0.46;

/**
 * Limb node names. Humans ship `Arm_*` plus `Leg_*`/`Foot_*`; the donkey GLB
 * ships quadruped legs, where the front pair takes the rig's arm slots and the
 * back pair the leg slots (same layout as the procedural donkey figure).
 */
const ARM_NAMES = { left: ['Arm_L', 'FrontLeg_L'], right: ['Arm_R', 'FrontLeg_R'] } as const;
const LEG_NAMES = {
    left: ['Leg_L', 'BackLeg_L', 'Foot_L'],
    right: ['Leg_R', 'BackLeg_R', 'Foot_R'],
} as const;

function pickLimb(meshes: Map<string, Mesh>, names: readonly string[]): Mesh | undefined {
    for (const name of names) {
        const mesh = meshes.get(name);
        if (mesh) return mesh;
    }
    return undefined;
}

/** The modelled avatar ships vertex colours only, like the procedural figures. */
const vertexMaterial = new MeshLambertMaterial({ vertexColors: true });

/**
 * Triangle-partition fractions for single-mesh avatar GLBs (dev-GUI tunable).
 * Only used when a GLB has no named limb nodes; named parts (Arm_L/R, Foot_L/R)
 * are animated exactly instead. Fractions: y of body height, x of half-width.
 */
export const avatarSplit = {
    /** Legs live below this height. */
    hipY: 0.4,
    /** Arms live below this height; hood/head above stay rigid. */
    shoulderY: 0.6,
    /** |x| beyond this belongs to an arm. */
    armX: 0.54,
    /** |x| beyond this belongs to a leg. */
    legX: 0.12,
};

function collectMeshes(root: Object3D): Map<string, Mesh> {
    const meshes = new Map<string, Mesh>();
    root.traverse((node) => {
        const mesh = node as Mesh;
        if (mesh.isMesh) meshes.set(mesh.name, mesh);
    });
    return meshes;
}

/**
 * Bakes the node transform into the geometry so every part ends up in one
 * model space (faces +Z). Grounding to y=0 happens once per ensemble in
 * `loadAvatarRig`, after all meshes are baked.
 */
function bakedGeometry(mesh: Mesh): BufferGeometry {
    const geometry = mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld);
    return geometry;
}

const lambertCache = new Map<Material, Material>();

function lambertFromMaterial(material: Material): Material {
    const cached = lambertCache.get(material);
    if (cached) return cached;
    const src = material as MeshStandardMaterial;
    if (!('map' in src)) return material;
    const converted = new MeshLambertMaterial({
        map: src.map ?? null,
        normalMap: src.normalMap ?? null,
        emissive: src.emissive,
        emissiveMap: src.emissiveMap ?? null,
        emissiveIntensity: src.emissiveIntensity ?? 1,
        alphaMap: src.alphaMap ?? null,
        transparent: src.transparent,
        opacity: src.opacity,
        alphaTest: src.alphaTest,
        side: src.side ?? DoubleSide,
    });
    converted.name = src.name;
    lambertCache.set(material, converted);
    return converted;
}

function materialForMesh(mesh: Mesh): Material | Material[] {
    if (mesh.geometry.getAttribute('color')) return vertexMaterial;
    if (Array.isArray(mesh.material)) return mesh.material.map(lambertFromMaterial);
    return lambertFromMaterial(mesh.material as Material);
}

/**
 * Pivot for a named limb. Honours the node's authored origin (in the grounded
 * model space) when it sits on the limb itself — Joseph's arms hinge at the
 * elbow this way, carrying staff/lantern. Exports that keep every origin at
 * the model centre fall back to the limb's inner-top corner (shoulder / ankle)
 * so the shared walk animation rotates it like the procedural figures; the
 * inner edge is whichever x is closer to the body centre because exports may
 * mirror the model ("left" is not always negative x).
 */
function limbPivot(src: Mesh, baked: Map<Mesh, BufferGeometry>, groundShift: number): Group {
    const geometry = baked.get(src)!;
    const box = geometry.boundingBox!;

    const origin = new Vector3().setFromMatrixPosition(src.matrixWorld);
    origin.y -= groundShift;
    const size = box.getSize(new Vector3());
    const pad = Math.max(size.x, size.y, size.z) * 0.05;
    const authored =
        origin.x >= box.min.x - pad &&
        origin.x <= box.max.x + pad &&
        origin.y >= box.min.y - pad &&
        origin.y <= box.max.y + pad &&
        origin.z >= box.min.z - pad &&
        origin.z <= box.max.z + pad;

    const x = authored
        ? origin.x
        : Math.abs(box.min.x) < Math.abs(box.max.x)
          ? box.min.x
          : box.max.x;
    const y = authored ? origin.y : box.max.y;
    const z = authored ? origin.z : (box.min.z + box.max.z) / 2;

    const mesh = new Mesh(geometry, materialForMesh(src));
    mesh.position.set(-x, -y, -z);
    mesh.castShadow = true;

    const pivot = new Group();
    pivot.position.set(x, y, z);
    pivot.add(mesh);
    return pivot;
}

type SplitPart = 'body' | 'armL' | 'armR' | 'legL' | 'legR';

/**
 * For a single-mesh humanoid GLB, partition triangles into body / arms / legs
 * by centroid so Villager's existing limb-pivot animation still works.
 */
function partitionTriangles(geometry: BufferGeometry): Record<SplitPart, number[]> {
    const index = geometry.index;
    const pos = geometry.getAttribute('position');
    const buckets: Record<SplitPart, number[]> = {
        body: [],
        armL: [],
        armR: [],
        legL: [],
        legR: [],
    };
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const height = Math.max(box.max.y - box.min.y, 0.001);
    const hipY = box.min.y + height * avatarSplit.hipY;
    // Arms stop at the shoulder line; everything above (hood sides, head,
    // collar flaps) must stay rigid. The hood drapes down beside the cheeks to
    // arm height in x, so a higher cut makes head sections swing with the arms.
    const shoulderY = box.min.y + height * avatarSplit.shoulderY;
    const halfWidth = Math.max(Math.abs(box.min.x), Math.abs(box.max.x));
    const armX = halfWidth * avatarSplit.armX;
    const legX = halfWidth * avatarSplit.legX;

    const triangles = index ? index.count / 3 : pos.count / 3;
    for (let t = 0; t < triangles; t++) {
        const i0 = index ? index.getX(t * 3) : t * 3;
        const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
        const x = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
        const y = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
        let part: SplitPart = 'body';
        if (y < hipY) part = x < -legX ? 'legL' : x > legX ? 'legR' : 'body';
        else if (y < shoulderY && Math.abs(x) > armX) part = x < 0 ? 'armL' : 'armR';
        buckets[part].push(i0, i1, i2);
    }
    return buckets;
}

function subGeometry(geometry: BufferGeometry, indices: number[]): BufferGeometry {
    const out = new BufferGeometry();
    for (const name of Object.keys(geometry.attributes)) {
        const attr = geometry.getAttribute(name);
        const itemSize = attr.itemSize;
        const ArrayCtor = attr.array.constructor as new (length: number) => Float32Array;
        const arr = new ArrayCtor(indices.length * itemSize);
        for (let i = 0; i < indices.length; i++) {
            const vi = indices[i];
            for (let k = 0; k < itemSize; k++) {
                arr[i * itemSize + k] = attr.getComponent(vi, k);
            }
        }
        out.setAttribute(name, new BufferAttribute(arr, itemSize, attr.normalized));
    }
    return out;
}

function addPartMesh(
    parent: Group,
    geometry: BufferGeometry,
    material: Material | Material[],
): void {
    if (geometry.getAttribute('position').count === 0) {
        geometry.dispose();
        return;
    }
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    parent.add(mesh);
}

/**
 * Builds an animated rig from a single-mesh humanoid by cutting it into body,
 * arms and legs around heuristic pivots; preserves textured and vertex materials.
 */
function splitMeshRig(
    meshes: Mesh[],
    scale: number,
    baked: Map<Mesh, BufferGeometry>,
): ToyFigureRig {
    const body = new Group();
    const arms = { left: new Group(), right: new Group() };
    const legs = { left: new Group(), right: new Group() };
    const visual = new Group();
    visual.name = 'avatar';
    visual.scale.setScalar(scale);
    visual.add(body, arms.left, arms.right, legs.left, legs.right);

    for (const src of meshes) {
        // Already baked into model space and grounded by the caller.
        const geometry = baked.get(src)!;
        const material = materialForMesh(src);
        const buckets = partitionTriangles(geometry);
        addPartMesh(body, subGeometry(geometry, buckets.body), material);

        const limbPivotFromIndices = (indices: number[]): Group => {
            const limbGeo = subGeometry(geometry, indices);
            limbGeo.computeBoundingBox();
            const box = limbGeo.boundingBox!;
            const x = Math.abs(box.min.x) < Math.abs(box.max.x) ? box.min.x : box.max.x;
            const y = box.max.y;
            const z = (box.min.z + box.max.z) / 2;
            const mesh = new Mesh(limbGeo, material);
            mesh.position.set(-x, -y, -z);
            mesh.castShadow = true;
            const pivot = new Group();
            pivot.position.set(x, y, z);
            pivot.add(mesh);
            return pivot;
        };

        const leftArm = limbPivotFromIndices(buckets.armL);
        const rightArm = limbPivotFromIndices(buckets.armR);
        const leftLeg = limbPivotFromIndices(buckets.legL);
        const rightLeg = limbPivotFromIndices(buckets.legR);
        arms.left.add(leftArm);
        arms.right.add(rightArm);
        legs.left.add(leftLeg);
        legs.right.add(rightLeg);
    }

    return { visual, body, arms, legs };
}

/**
 * Static (non-limb) parts grouped by source material, merged within each group:
 * vertex-colored GLBs stay one mesh; textured GLBs keep their Lambert maps.
 */
function buildBody(staticMeshes: Mesh[], baked: Map<Mesh, BufferGeometry>): Group {
    const groups = new Map<string, { material: Material | Material[]; meshes: Mesh[] }>();
    for (const src of staticMeshes) {
        const material = src.material;
        const key = Array.isArray(material)
            ? material.map((entry) => entry.uuid).join('|')
            : material.uuid;
        let group = groups.get(key);
        if (!group) {
            group = { material: materialForMesh(src), meshes: [] };
            groups.set(key, group);
        }
        group.meshes.push(src);
    }

    const body = new Group();
    for (const group of groups.values()) {
        if (!Array.isArray(group.material) && group.meshes.length > 1) {
            const mesh = new Mesh(
                mergeParts(group.meshes.map((src) => baked.get(src)!)),
                group.material,
            );
            mesh.castShadow = true;
            body.add(mesh);
            continue;
        }
        for (const src of group.meshes) {
            const mesh = new Mesh(baked.get(src)!, materialForMesh(src));
            mesh.castShadow = true;
            body.add(mesh);
        }
    }
    return body;
}

/** Parsed GLTF scenes per URL, so rig rebuilds (dev-GUI split tuning) are cheap. */
const gltfCache = new Map<string, Object3D>();

export interface LanternLight {
    color: string;
    intensity: number;
    /** World-unit reach (0 = infinite). */
    distance: number;
    /** Falloff exponent (2 is standard). */
    decay?: number;
}

export interface AvatarRigOptions {
    /** Uniform scale for the rig; ignored when `fitHeight` is set. */
    scale?: number;
    /** Measure the model's height and scale it to this world-unit height. */
    fitHeight?: number;
    /** Multiplier on the shared arm swing (default 1 = full shared swing). */
    armSwingScale?: number;
    /** Multiplier on the shared leg swing (default 1 = full shared swing). */
    legSwingScale?: number;
    /**
     * Adds a point light at the GLB's `LanternGlow` node (named-part rigs
     * only). When that node is a child of a named limb, the light is parented
     * to the limb's pivot so it swings with the limb.
     */
    lantern?: LanternLight;
}

/** Node name that marks the lantern light position in a GLB (e.g. Joseph). */
const LANTERN_ANCHOR_NAME = 'LanternGlow';

function attachLantern(
    config: LanternLight,
    root: Object3D,
    limbPivots: Map<Object3D, Group>,
    fallbackParent: Group,
    groundShift: number,
): void {
    const anchor = root.getObjectByName(LANTERN_ANCHOR_NAME);
    if (!anchor) return;

    const position = anchor.getWorldPosition(new Vector3());
    position.y -= groundShift;

    // If the anchor is parented to a named limb in the GLB, hang the light on
    // that limb's pivot; otherwise it rides the root (grounded model space).
    let host: Group | null = null;
    for (let node: Object3D | null = anchor.parent; node && node !== root; node = node.parent) {
        const pivot = limbPivots.get(node);
        if (pivot) {
            host = pivot;
            break;
        }
    }

    const light = new PointLight(
        config.color,
        config.intensity,
        config.distance,
        config.decay ?? 2,
    );
    light.name = 'lantern-light';
    if (host) {
        light.position.copy(position).sub(host.position);
        host.add(light);
    } else {
        light.position.copy(position);
        fallbackParent.add(light);
    }
}

function applySwingScales(rig: ToyFigureRig, options: AvatarRigOptions): ToyFigureRig {
    if (options.armSwingScale !== undefined) rig.armSwingScale = options.armSwingScale;
    if (options.legSwingScale !== undefined) rig.legSwingScale = options.legSwingScale;
    return rig;
}

/**
 * Loads an avatar GLB (Meshopt-compressed) and wraps it in the same
 * `ToyFigureRig` the procedural figure exposes, so `Villager` drives it
 * unchanged. Named limb pairs become animated pivots — arms `Arm_L/R` (or
 * `FrontLeg_L/R`), legs `Leg_L/R`, `Foot_L/R` or `BackLeg_L/R`. Either pair
 * may be omitted (e.g. Joseph ships legs only): omitted limbs stay rigid in
 * the body and their pivots are empty groups. Models with no complete named
 * pair are partitioned heuristically.
 */
export async function loadAvatarRig(
    url = '/models/player-avatar.glb',
    options: AvatarRigOptions = {},
): Promise<ToyFigureRig> {
    let root = gltfCache.get(url);
    if (!root) {
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        const gltf = await loader.loadAsync(url);
        root = gltf.scene;
        gltfCache.set(url, root);
    }
    root.updateMatrixWorld(true);
    const meshes = collectMeshes(root);

    const armL = pickLimb(meshes, ARM_NAMES.left);
    const armR = pickLimb(meshes, ARM_NAMES.right);
    const legL = pickLimb(meshes, LEG_NAMES.left);
    const legR = pickLimb(meshes, LEG_NAMES.right);
    // A pair only counts when both sides exist; pairs are independent. Joseph
    // ships legs only (sandals under a rigid robe), so the rest stays static
    // in the body and his absent arm pivots are empty groups.
    const armsNamed = !!armL && !!armR;
    const legsNamed = !!legL && !!legR;
    const halfPair = !!armL !== !!armR || !!legL !== !!legR;
    if (halfPair) {
        console.warn(
            'avatar GLB has a half-named limb pair (need Arm_L + Arm_R, or' +
                ' Leg_L/Foot_L/BackLeg_L + Leg_R/Foot_R/BackLeg_R);' +
                ' falling back to the heuristic triangle split',
        );
    }
    const hasRig = !halfPair && (armsNamed || legsNamed);

    const limbMeshes = [armL, armR, legL, legR].filter((mesh): mesh is Mesh => !!mesh);

    // Bake every mesh into model space exactly once (the finale's Mary + donkey
    // GLB has a ~2M-triangle Body; re-cloning it per consumer would thrash).
    const baked = new Map<Mesh, BufferGeometry>();
    for (const mesh of meshes.values()) baked.set(mesh, bakedGeometry(mesh));

    // Stand the ensemble on y = 0 (exports may center it on the origin) and
    // measure it once; Villager writes `visual.position.y` (bob) directly, so
    // the geometry itself must reach y = 0 at the hooves.
    let minY = Infinity;
    let maxY = -Infinity;
    for (const geometry of baked.values()) {
        geometry.computeBoundingBox();
        minY = Math.min(minY, geometry.boundingBox!.min.y);
        maxY = Math.max(maxY, geometry.boundingBox!.max.y);
    }
    for (const geometry of baked.values()) geometry.translate(0, -minY, 0);
    const scale = options.fitHeight
        ? options.fitHeight / Math.max(maxY - minY, 0.001)
        : (options.scale ?? AVATAR_SCALE);

    const limbSet = new Set(limbMeshes);
    const staticMeshes: Mesh[] = [];
    for (const mesh of meshes.values()) {
        if (hasRig && limbSet.has(mesh)) continue;
        staticMeshes.push(mesh);
    }

    if (!hasRig) {
        return applySwingScales(splitMeshRig(staticMeshes, scale, baked), options);
    }

    const body = buildBody(staticMeshes, baked);
    const arms = {
        left: armL ? limbPivot(armL, baked, minY) : new Group(),
        right: armR ? limbPivot(armR, baked, minY) : new Group(),
    };
    const legs = {
        left: legL ? limbPivot(legL, baked, minY) : new Group(),
        right: legR ? limbPivot(legR, baked, minY) : new Group(),
    };

    const visual = new Group();
    visual.name = 'avatar';
    visual.scale.setScalar(scale);
    visual.add(body, arms.left, arms.right, legs.left, legs.right);

    if (options.lantern) {
        const limbPivots = new Map<Object3D, Group>();
        if (armL) limbPivots.set(armL, arms.left);
        if (armR) limbPivots.set(armR, arms.right);
        if (legL) limbPivots.set(legL, legs.left);
        if (legR) limbPivots.set(legR, legs.right);
        attachLantern(options.lantern, root, limbPivots, visual, minY);
    }

    return applySwingScales({ visual, body, arms, legs }, options);
}
