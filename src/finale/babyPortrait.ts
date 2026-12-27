import {
    AmbientLight,
    Box3,
    DirectionalLight,
    DoubleSide,
    Group,
    MathUtils,
    Mesh,
    MeshLambertMaterial,
    MeshStandardMaterial,
    PerspectiveCamera,
    PointLight,
    Scene,
    Vector3,
    WebGLRenderer,
    type Material,
    type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { config } from '../config';
import { createSwaddledBaby } from './cast';

/**
 * Small transparent portrait of the swaddled newborn for the finale card.
 * Uses its own tiny renderer so the baby is part of the ending card instead of
 * an object in the manger scene (the cutscene only walks the family there).
 */
export interface BabyPortrait {
    /** Canvas for the card's portrait slot. */
    readonly canvas: HTMLCanvasElement;
    /** Advance the gentle breathing turn and redraw. Call only while visible. */
    update(dt: number): void;
}

/** Card artwork size; CSS scales it to the slot. */
const WIDTH = 420;
const HEIGHT = 360;

const WARM_FILL = { color: '#ffb45e', intensity: 0.4 };

/**
 * Camera roll about the view axis (degrees). The procedural baby lies along
 * local Z, which the overhead 3/4 view would otherwise put on a diagonal (head
 * to the SW); this turns the head to the top of the card.
 */
const ROLL_DEG = 130;

/** Rotation the procedural fallback was tuned with (the GLB uses config). */
const FALLBACK_ROTATION = { x: 7, y: -11, z: -24 };

const BABY_MODEL_URL = '/models/baby-jesus-0.03.glb';
const BABY_TARGET_SIZE = 0.4;
const BABY_GLB_DISTANCE = 0.86;
/** Model faces +Z; look from slightly right and above so the face reads. */
const BABY_GLB_VIEW_DIR = new Vector3(0.32, 0.28, 1).normalize();

const glbVertexMaterial = new MeshLambertMaterial({ vertexColors: true });

let preloadPromise: Promise<Object3D> | null = null;
let preloadedModel: Object3D | null = null;
let prebuiltPortrait: BabyPortraitInternal | null = null;
let prebuiltPortraitReady: Promise<BabyPortraitInternal> | null = null;

/** Warm the GLB and build the portrait renderer early (e.g. 1 task left). */
export function preloadBabyPortraitModel(): void {
    void ensureBabyPortraitReady();
}

export async function getBabyModelClone(): Promise<Object3D> {
    const model = await loadBabyModel();
    return model.clone(true);
}

async function loadBabyModel(): Promise<Object3D> {
    if (preloadedModel) return preloadedModel;
    if (!preloadPromise) {
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        preloadPromise = loader
            .loadAsync(BABY_MODEL_URL)
            .then(async (gltf) => {
                const textureImages: Array<{ decode?: () => Promise<void> }> = [];
                gltf.scene.traverse((node) => {
                    const mesh = node as Mesh;
                    if (!mesh.isMesh) return;
                    // Vertex-colored pipeline GLBs use our shared Lambert material.
                    if (mesh.geometry.getAttribute('color')) {
                        mesh.material = glbVertexMaterial;
                        return;
                    }
                    // Textured GLBs (e.g. the full baby-jesus diorama): convert PBR
                    // materials to Lambert so they render reliably under this tiny
                    // portrait's simple lights, while keeping the color/normal maps.
                    const toLambert = (material: Material): Material => {
                        const src = material as MeshStandardMaterial;
                        if (!('map' in src)) return material;
                        for (const tex of [src.map, src.normalMap, src.emissiveMap, src.alphaMap]) {
                            const image = (
                                tex as { image?: { decode?: () => Promise<void> } } | null
                            )?.image;
                            if (image?.decode) textureImages.push(image);
                        }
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
                        return converted;
                    };
                    mesh.material = Array.isArray(mesh.material)
                        ? mesh.material.map(toLambert)
                        : toLambert(mesh.material as Material);
                });

                // Ensure embedded textures are fully decoded before first paint.
                await Promise.all(
                    textureImages.map((image) => image.decode?.().catch(() => undefined)),
                );

                preloadedModel = gltf.scene as Object3D;
                return preloadedModel;
            })
            .catch((error) => {
                // Allow a later retry if the load failed.
                preloadPromise = null;
                throw error;
            });
    }
    return preloadPromise;
}

/** Create once (and start loading) so the finale can reveal it without flashing. */
function ensureBabyPortrait(): BabyPortraitInternal {
    if (!prebuiltPortrait) prebuiltPortrait = createBabyPortrait();
    return prebuiltPortrait;
}

/** Build the portrait and resolve only once the GLB model is ready (or failed). */
export function ensureBabyPortraitReady(): Promise<BabyPortraitInternal> {
    if (!prebuiltPortraitReady) {
        const portrait = ensureBabyPortrait();
        prebuiltPortraitReady = loadBabyModel()
            .then((model) => {
                portrait.showModel(model.clone(true));
                return portrait;
            })
            .catch((error) => {
                console.warn('baby glb failed to load, keeping the placeholder', error);
                portrait.showFallback();
                return portrait;
            });
    }
    return prebuiltPortraitReady;
}

interface BabyPortraitInternal extends BabyPortrait {
    showModel(model: Object3D): void;
    showFallback(): void;
}

function createBabyPortrait(): BabyPortraitInternal {
    const canvas = document.createElement('canvas');
    canvas.className = 'hud-finale-portrait-canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'The newborn Jesus, swaddled and sleeping');

    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(WIDTH, HEIGHT, false);

    const scene = new Scene();
    scene.add(new AmbientLight(config.lighting.ambientColor, 0.75));

    const moon = new DirectionalLight(config.lighting.moonColor, 1.15);
    moon.position.set(...config.lighting.moonPosition);
    scene.add(moon);

    // Warm glow off the manger; kept off the swaddle so the cream stays cream.
    const fill = new PointLight(WARM_FILL.color, WARM_FILL.intensity, 4, 1.6);
    fill.position.set(0.5, 0.75, 0.55);
    scene.add(fill);

    const baby = new Group();
    scene.add(baby);

    let usingGlb = false;
    let hasModel = false;
    const applyRotation = () => {
        const r = usingGlb ? config.finale.babyRotationDeg : FALLBACK_ROTATION;
        baby.rotation.set(
            MathUtils.degToRad(r.x),
            MathUtils.degToRad(r.y),
            MathUtils.degToRad(r.z),
        );
    };

    const fallbackTarget = new Vector3(0.012, -0.01, 0.03);
    const camera = new PerspectiveCamera(32, WIDTH / HEIGHT, 0.01, 10);
    camera.position.set(0.17, 0.4, 0.31);
    const viewAxis = new Vector3().subVectors(camera.position, fallbackTarget).normalize();
    camera.up.set(0, 1, 0).applyAxisAngle(viewAxis, MathUtils.degToRad(ROLL_DEG));
    camera.lookAt(fallbackTarget);
    camera.updateProjectionMatrix();

    function showFallback(): void {
        if (hasModel) return;
        baby.clear();
        baby.add(createSwaddledBaby());
        usingGlb = false;
        applyRotation();
        camera.position.set(0.17, 0.4, 0.31);
        camera.up.set(0, 1, 0).applyAxisAngle(viewAxis, MathUtils.degToRad(ROLL_DEG));
        camera.lookAt(fallbackTarget);
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
    }

    function showModel(model: Object3D): void {
        const box = new Box3().setFromObject(model);
        const size = box.getSize(new Vector3());
        const center = box.getCenter(new Vector3());
        model.position.sub(center);

        const holder = new Group();
        holder.add(model);
        const fit = Math.max(size.x, size.y, size.z) || 1;
        holder.scale.setScalar(BABY_TARGET_SIZE / fit);
        holder.translateY(0.1);

        baby.clear();
        baby.add(holder);
        usingGlb = true;
        hasModel = true;
        applyRotation();

        // Frame slightly high in view (look above center) so top glow/headroom isn't clipped.
        const target = new Vector3(0, 0.05, 0);
        camera.position.copy(BABY_GLB_VIEW_DIR).multiplyScalar(BABY_GLB_DISTANCE).add(target);
        camera.up.set(0, 1, 0);
        camera.lookAt(target);
        camera.updateProjectionMatrix();

        // Warm the GPU (textures/shaders) before the card becomes visible.
        renderer.compile(scene, camera);
        renderer.render(scene, camera);
    }

    // Preload starts early (on world build / 1 task left). No procedural
    // flash: keep empty until the GLB is ready; fall back only if loading fails.
    if (preloadedModel) {
        showModel(preloadedModel.clone(true));
    }

    let time = 0;
    renderer.render(scene, camera);

    return {
        canvas,
        showModel,
        showFallback,
        update(dt) {
            time += dt;
            // Apply live so dev-GUI tweaks show immediately, then add the
            // barely-there turn so the portrait stays alive.
            applyRotation();
            baby.rotation.y += Math.sin(time * 0.45) * 0.12;
            baby.position.y = Math.sin(time * 0.9) * 0.002;
            renderer.render(scene, camera);
        },
    };
}
