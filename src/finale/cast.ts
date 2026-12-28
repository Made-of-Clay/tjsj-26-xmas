import {
    BoxGeometry,
    ConeGeometry,
    CylinderGeometry,
    Group,
    Mesh,
    MeshLambertMaterial,
    SphereGeometry,
    TorusGeometry,
    type BufferGeometry,
} from 'three';
import { colorize, mergeParts } from '../helpers/vertexGeometry';
import type { LanternLight } from '../villager/avatarFigure';
import type { ToyFigureRig, ToyFigureSpec } from '../villager/toyFigure';

/**
 * Step 05 cast specs. Humans reuse the villager's `ToyFigureSpec` (identical
 * motion language); the donkey builds a rig with the same pivot layout so the
 * walker class drives it unchanged.
 */
export const MARY: ToyFigureSpec = {
    robe: '#5c6f9e',
    trim: '#e8dcc6',
    apron: '#e8dcc6',
    skin: '#e6b189',
    hair: '#5a4636',
    hat: null,
    beard: null,
    seed: 11,
    scale: 0.75,
};

export const JOSEPH: ToyFigureSpec = {
    robe: '#7a5a44',
    trim: '#5c4433',
    apron: null,
    skin: '#e0a87e',
    hair: '#4a3527',
    hat: '#6f4b2e',
    beard: '#5a4636',
    seed: 7,
    scale: 0.8,
};

const DONKEY = {
    coat: '#9a9aa5',
    coatShade: '#84858f',
    mane: '#4e4f58',
    muzzle: '#c9c9d2',
    hooves: '#3a3b42',
};

/** Lateral figure-local offsets so the pair reads as walking side by side. */
export const SIDE_OFFSETS = { joseph: 0, maryDonkey: 0.3 } as const;

export interface CastModel {
    url: string;
    /** Measured model height in world units. */
    fitHeight: number;
    /** Multiplier on the shared arm swing (default 1 = full swing). */
    armSwingScale?: number;
    /** Adds a point light at the GLB's `LanternGlow` node when present. */
    lantern?: LanternLight;
}

/**
 * Modelled Mary riding the donkey — replaces the procedural Mary and donkey
 * walkers in the finale. Legs named `FrontLeg_*`/`BackLeg_*` become the swing
 * pivots; everything else (Mary, donkey body, heads) stays rigid. `fitHeight`
 * sizes the measured GLB to sit a head above Joseph (he stands 0.46 tall).
 */
export const MARY_DONKEY: CastModel = { url: '/models/mary-donkey.glb', fitHeight: 0.5 };

/**
 * Modelled Joseph — replaces the procedural Joseph placeholder in the finale.
 * Named parts: elbows (`Arm_L/R`) hinge the forearms with staff/lantern and
 * the sandals/ankles (`Leg_L/R`) swing below a rigid robe. `fitHeight` matches
 * the player's 0.46 world height; `armSwingScale` halves the shared arm swing
 * (1 = full shared swing, 0 = arms still). The lantern light sits at the GLB's
 * `LanternGlow` node (bottom of the lantern, child of `Arm_R`).
 */
export const JOSEPH_MODEL: CastModel = {
    url: '/models/joseph.glb',
    fitHeight: 0.46,
    armSwingScale: 0.5,
    lantern: {
        color: '#ffb86a',
        intensity: 0.02,
        distance: 0.5,
        decay: 2,
    },
};

const castMaterial = new MeshLambertMaterial({ vertexColors: true });

function part(geometry: BufferGeometry): Mesh {
    const mesh = new Mesh(geometry, castMaterial);
    mesh.castShadow = true;
    return mesh;
}

/**
 * Toy donkey facing +Z, same pivot layout as the toy human: front legs sit in
 * `arms`, back legs in `legs`, so Villager's walk animation drives it as-is.
 */
export function createDonkeyRig(): ToyFigureRig {
    const body = new CylinderGeometry(0.075, 0.085, 0.3, 8);
    body.rotateX(Math.PI / 2);
    body.translate(0, 0.19, -0.01);

    const rump = new SphereGeometry(0.085, 10, 8);
    rump.translate(0, 0.2, -0.14);
    const chest = new SphereGeometry(0.08, 10, 8);
    chest.translate(0, 0.2, 0.12);

    const neck = new BoxGeometry(0.07, 0.18, 0.09);
    neck.rotateX(-0.5);
    neck.translate(0, 0.28, 0.17);

    const head = new BoxGeometry(0.085, 0.085, 0.14);
    head.translate(0, 0.37, 0.25);
    const muzzle = new BoxGeometry(0.07, 0.05, 0.06);
    muzzle.translate(0, 0.35, 0.32);

    const parts: BufferGeometry[] = [
        colorize(body, DONKEY.coat, 0.06, 1),
        colorize(rump, DONKEY.coat, 0.06, 2),
        colorize(chest, DONKEY.coat, 0.06, 3),
        colorize(neck, DONKEY.coat, 0.06, 4),
        colorize(head, DONKEY.coat, 0.06, 5),
        colorize(muzzle, DONKEY.muzzle, 0.04, 6),
    ];
    for (const side of [-1, 1]) {
        const ear = new ConeGeometry(0.02, 0.09, 5);
        ear.rotateX(0.25);
        ear.translate(side * 0.03, 0.45, 0.22);
        parts.push(colorize(ear, DONKEY.coatShade, 0.06, side + 3));
    }
    const mane = new BoxGeometry(0.02, 0.14, 0.16);
    mane.rotateX(-0.5);
    mane.translate(0, 0.32, 0.1);
    parts.push(colorize(mane, DONKEY.mane, 0.05, 7));

    const tail = new CylinderGeometry(0.012, 0.016, 0.16, 5);
    tail.rotateX(0.35);
    tail.translate(0, 0.18, -0.22);
    parts.push(colorize(tail, DONKEY.mane, 0.05, 8));
    const tuft = new SphereGeometry(0.025, 6, 5);
    tuft.translate(0, 0.1, -0.25);
    parts.push(colorize(tuft, DONKEY.mane, 0.05, 9));

    const leg = (salt: number): BufferGeometry => {
        const shin = new CylinderGeometry(0.022, 0.026, 0.15, 6);
        shin.translate(0, -0.075, 0);
        const hoof = new CylinderGeometry(0.026, 0.026, 0.03, 6);
        hoof.translate(0, -0.155, 0);
        return mergeParts([
            colorize(shin, DONKEY.coatShade, 0.06, salt),
            colorize(hoof, DONKEY.hooves, 0.04, salt + 1),
        ]);
    };

    const legPivot = (x: number, z: number, salt: number): Group => {
        const pivot = new Group();
        pivot.position.set(x, 0.17, z);
        pivot.add(part(leg(salt)));
        return pivot;
    };

    const visual = new Group();
    visual.scale.setScalar(0.78);
    visual.add(
        part(mergeParts(parts)),
        legPivot(-0.05, 0.11, 10), // front-left
        legPivot(0.05, 0.11, 12), // front-right
        legPivot(-0.055, -0.12, 14), // back-left
        legPivot(0.055, -0.12, 16), // back-right
    );
    const [frontLeft, frontRight, backLeft, backRight] = visual.children.slice(1) as Array<Group>;

    return {
        visual,
        body: new Group(),
        arms: { left: frontLeft, right: frontRight },
        legs: { left: backLeft, right: backRight },
    };
}

const BABY = {
    wrap: '#ece0c8',
    wrapShade: '#d7c2a0',
    skin: '#e6b189',
    eyes: '#3a2f28',
};

/**
 * Swaddled newborn for the finale card. Local space: bundle along Z (feet at
 * -Z, head at +Z) lying on its back, face toward +Y. The portrait module tilts
 * the camera overhead so the face and the swaddle folds read at a glance.
 */
export function createSwaddledBaby(): Group {
    const parts: BufferGeometry[] = [];

    // Wrapped body, slightly narrower at the feet, with a rolled blanket edge.
    const body = new CylinderGeometry(0.057, 0.046, 0.15, 12);
    body.rotateX(Math.PI / 2);
    body.translate(0, 0, -0.015);
    parts.push(colorize(body, BABY.wrap, 0.05, 31));

    const shoulder = new SphereGeometry(0.057, 12, 9);
    shoulder.translate(0, 0, 0.058);
    parts.push(colorize(shoulder, BABY.wrap, 0.05, 32));

    const feet = new SphereGeometry(0.046, 10, 8);
    feet.scale(1, 0.96, 1.08);
    feet.translate(0, 0, -0.088);
    parts.push(colorize(feet, BABY.wrapShade, 0.05, 33));

    // Two swaddle bands read as the wrapped folds across the bundle.
    for (const [z, salt] of [
        [-0.03, 34],
        [0.025, 35],
    ] as const) {
        const band = new TorusGeometry(0.058, 0.007, 6, 16);
        band.translate(0, 0, z);
        parts.push(colorize(band, BABY.wrapShade, 0.04, salt));
    }

    // Hooded head: blanket cap opens upward so the face stays clear.
    const hood = new SphereGeometry(0.049, 12, 10, 0, Math.PI * 2, Math.PI * 0.4, Math.PI * 0.6);
    hood.translate(0, 0.004, 0.108);
    parts.push(colorize(hood, BABY.wrap, 0.05, 36));

    const head = new SphereGeometry(0.041, 12, 10);
    head.translate(0, 0.014, 0.114);
    parts.push(colorize(head, BABY.skin, 0.04, 37));

    const hoodRim = new TorusGeometry(0.045, 0.009, 6, 18);
    hoodRim.rotateX(Math.PI / 2);
    hoodRim.translate(0, 0.024, 0.111);
    parts.push(colorize(hoodRim, BABY.wrapShade, 0.04, 38));

    // Sleeping face: closed eyes and a small nose on the upturned side. The
    // crown is +Z, so eyes sit ahead of the nose (toward the forehead).
    for (const x of [-0.014, 0.014]) {
        const eye = new SphereGeometry(0.006, 6, 5);
        eye.scale(1, 0.45, 1);
        eye.translate(x, 0.042, 0.14);
        parts.push(colorize(eye, BABY.eyes, 0, 39));
    }
    const nose = new SphereGeometry(0.006, 6, 5);
    nose.translate(0, 0.048, 0.132);
    parts.push(colorize(nose, BABY.skin, 0, 40));

    const mesh = new Mesh(mergeParts(parts), castMaterial);
    mesh.castShadow = true;

    const group = new Group();
    group.name = 'swaddled-baby';
    group.add(mesh);
    return group;
}
