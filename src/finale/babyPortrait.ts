import {
    AmbientLight,
    DirectionalLight,
    Group,
    MathUtils,
    PerspectiveCamera,
    PointLight,
    Scene,
    Vector3,
    WebGLRenderer,
} from 'three';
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
const WIDTH = 360;
const HEIGHT = 300;

const WARM_FILL = { color: '#ffb45e', intensity: 0.4 };

/**
 * Camera roll about the view axis (degrees). The baby lies along local Z, which
 * the overhead 3/4 view would otherwise put on a diagonal (head to the SW);
 * this turns the head to the top of the card.
 */
const ROLL_DEG = 130;

export function createBabyPortrait(): BabyPortrait {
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
    baby.add(createSwaddledBaby());
    scene.add(baby);

    const applyRotation = () => {
        const r = config.finale.babyRotationDeg;
        baby.rotation.set(
            MathUtils.degToRad(r.x),
            MathUtils.degToRad(r.y),
            MathUtils.degToRad(r.z),
        );
    };
    applyRotation();

    const target = new Vector3(0.012, -0.01, 0.03);
    const camera = new PerspectiveCamera(32, WIDTH / HEIGHT, 0.01, 10);
    camera.position.set(0.17, 0.4, 0.31);
    const viewAxis = new Vector3().subVectors(camera.position, target).normalize();
    camera.up.set(0, 1, 0).applyAxisAngle(viewAxis, MathUtils.degToRad(ROLL_DEG));
    camera.lookAt(target);

    let time = 0;
    renderer.render(scene, camera);

    return {
        canvas,
        update(dt) {
            time += dt;
            // Barely-there turn and breathing bob keep the portait alive.
            baby.rotation.y = Math.sin(time * 0.45) * 0.16;
            baby.rotation.y = Math.sin(time * 1.1) * 0.002;
            // Apply live so dev-GUI tweaks show immediately.
            applyRotation();
            renderer.render(scene, camera);
        },
    };
}
