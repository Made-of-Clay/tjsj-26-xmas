import { Group, Mesh, MeshLambertMaterial, type BufferGeometry, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeParts } from '../helpers/vertexGeometry';
import type { ToyFigureRig } from './toyFigure';

/** Modelled avatar is authored 1 m tall; toy figures sit around 0.46. */
export const AVATAR_SCALE = 0.46;

const ARM_NAMES = ['Arm_L', 'Arm_R'] as const;
const FOOT_NAMES = ['Foot_L', 'Foot_R'] as const;

/** The modelled avatar ships vertex colours only, like the procedural figures. */
const material = new MeshLambertMaterial({ vertexColors: true });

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

/**
 * Pivot at the limb's inner-top corner (shoulder / ankle) so the shared walk
 * animation rotates it the same way it rotates the procedural figures.
 */
function limbPivot(geometry: BufferGeometry, side: -1 | 1): Group {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const x = side < 0 ? box.max.x : box.min.x;
    const y = box.max.y;
    const z = (box.min.z + box.max.z) / 2;

    const mesh = new Mesh(geometry, material);
    mesh.position.set(-x, -y, -z);
    mesh.castShadow = true;

    const pivot = new Group();
    pivot.position.set(x, y, z);
    pivot.add(mesh);
    return pivot;
}

/**
 * Loads `player_avatar.glb` (Meshopt-compressed) and wraps it in the same
 * `ToyFigureRig` the procedural figure exposes, so `Villager` drives it
 * unchanged: merge the static parts into one body mesh, keep each arm and foot
 * in its own pivot.
 */
export async function loadAvatarRig(
    url = '/models/player_avatar.glb',
    scale = AVATAR_SCALE,
): Promise<ToyFigureRig> {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(url);

    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const meshes = collectMeshes(root);

    const missing = [...ARM_NAMES, ...FOOT_NAMES].filter((name) => !meshes.has(name));
    if (missing.length > 0) throw new Error(`avatar is missing limbs: ${missing.join(', ')}`);

    const limbNames = new Set<string>([...ARM_NAMES, ...FOOT_NAMES]);
    const staticParts: BufferGeometry[] = [];
    for (const [name, mesh] of meshes) {
        if (limbNames.has(name)) continue;
        staticParts.push(bakedGeometry(mesh));
    }

    const bodyMesh = new Mesh(mergeParts(staticParts), material);
    bodyMesh.castShadow = true;
    const body = new Group();
    body.add(bodyMesh);

    const arms = {
        left: limbPivot(bakedGeometry(meshes.get('Arm_L')!), -1),
        right: limbPivot(bakedGeometry(meshes.get('Arm_R')!), 1),
    };
    const legs = {
        left: limbPivot(bakedGeometry(meshes.get('Foot_L')!), -1),
        right: limbPivot(bakedGeometry(meshes.get('Foot_R')!), 1),
    };

    const visual = new Group();
    visual.name = 'avatar';
    visual.scale.setScalar(scale);
    visual.add(body, arms.left, arms.right, legs.left, legs.right);

    return { visual, body, arms, legs };
}
