import {
    BufferAttribute,
    BufferGeometry,
    DoubleSide,
    Group,
    Mesh,
    MeshLambertMaterial,
    MeshStandardMaterial,
    type Material,
    type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeParts } from '../helpers/vertexGeometry';
import type { ToyFigureRig } from './toyFigure';

/** Modelled avatar is authored 1 m tall; toy figures sit around 0.46. */
export const AVATAR_SCALE = 0.46;

/** Leg nodes may ship as `Leg_*` (Blender export) or `Foot_*` (older exports). */
const LEG_NAMES = { left: ['Leg_L', 'Foot_L'], right: ['Leg_R', 'Foot_R'] } as const;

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
 * Bakes the node transform the exporter bakes into the GLB into the geometry,
 * so every part ends up in one model space (feet at y=0, faces +Z).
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
 * Pivot at the limb's inner-top corner (shoulder / ankle) so the shared walk
 * animation rotates it the same way it rotates the procedural figures. The
 * inner edge is whichever x is closer to the body centre — exports may mirror
 * the model, so "left" is not always negative x.
 */
function limbPivot(src: Mesh): Group {
    const geometry = bakedGeometry(src);
    const box = geometry.boundingBox!;
    const x = Math.abs(box.min.x) < Math.abs(box.max.x) ? box.min.x : box.max.x;
    const y = box.max.y;
    const z = (box.min.z + box.max.z) / 2;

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
function splitMeshRig(meshes: Mesh[], scale: number): ToyFigureRig {
    const body = new Group();
    const arms = { left: new Group(), right: new Group() };
    const legs = { left: new Group(), right: new Group() };
    const visual = new Group();
    visual.name = 'avatar';
    visual.scale.setScalar(scale);
    visual.add(body, arms.left, arms.right, legs.left, legs.right);

    for (const src of meshes) {
        const geometry = bakedGeometry(src);
        // Some GLBs are centered on the origin; stand the figure on y = 0.
        geometry.computeBoundingBox();
        geometry.translate(0, -geometry.boundingBox!.min.y, 0);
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
function buildBody(staticMeshes: Mesh[]): Group {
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
                mergeParts(group.meshes.map((src) => bakedGeometry(src))),
                group.material,
            );
            mesh.castShadow = true;
            body.add(mesh);
            continue;
        }
        for (const src of group.meshes) {
            const mesh = new Mesh(bakedGeometry(src), materialForMesh(src));
            mesh.castShadow = true;
            body.add(mesh);
        }
    }
    return body;
}

/** Parsed GLTF scenes per URL, so rig rebuilds (dev-GUI split tuning) are cheap. */
const gltfCache = new Map<string, Object3D>();

/**
 * Loads an avatar GLB (Meshopt-compressed) and wraps it in the same
 * `ToyFigureRig` the procedural figure exposes, so `Villager` drives it
 * unchanged. If the model has named limb meshes (Arm_L/R plus Leg_L/R or
 * Foot_L/R) they become animated pivots; otherwise the whole model is
 * partitioned heuristically.
 */
export async function loadAvatarRig(
    url = '/models/player-avatar.glb',
    scale = AVATAR_SCALE,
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

    const armL = pickLimb(meshes, ['Arm_L']);
    const armR = pickLimb(meshes, ['Arm_R']);
    const legL = pickLimb(meshes, LEG_NAMES.left);
    const legR = pickLimb(meshes, LEG_NAMES.right);
    const hasRig = !!(armL && armR && legL && legR);

    const limbMeshes = [armL, armR, legL, legR].filter((mesh): mesh is Mesh => !!mesh);
    if (limbMeshes.length > 0 && !hasRig) {
        console.warn(
            'avatar GLB has partial limb names (need Arm_L, Arm_R and Leg_L/Foot_L,' +
                ' Leg_R/Foot_R); falling back to the heuristic triangle split',
        );
    }

    const limbSet = new Set(limbMeshes);
    const staticMeshes: Mesh[] = [];
    for (const mesh of meshes.values()) {
        if (hasRig && limbSet.has(mesh)) continue;
        staticMeshes.push(mesh);
    }

    if (!hasRig) {
        return splitMeshRig(staticMeshes, scale);
    }

    const body = buildBody(staticMeshes);

    const arms = {
        left: limbPivot(armL!),
        right: limbPivot(armR!),
    };
    const legs = {
        left: limbPivot(legL!),
        right: limbPivot(legR!),
    };

    const visual = new Group();
    visual.name = 'avatar';
    visual.scale.setScalar(scale);
    // Exports may keep the model centred on the origin; Villager drives
    // `visual.position.y` directly (bob), so ground via an inner group.
    const ground = new Group();
    for (const geometry of [
        ...staticMeshes.map((mesh) => bakedGeometry(mesh)),
        ...limbMeshes.map((mesh) => bakedGeometry(mesh)),
    ]) {
        geometry.computeBoundingBox();
        ground.position.y = Math.min(ground.position.y, -geometry.boundingBox!.min.y);
    }
    ground.add(body, arms.left, arms.right, legs.left, legs.right);
    visual.add(ground);

    return { visual, body, arms, legs };
}
