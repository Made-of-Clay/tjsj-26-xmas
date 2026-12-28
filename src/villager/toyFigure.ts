import {
    BoxGeometry,
    CylinderGeometry,
    Group,
    Mesh,
    MeshLambertMaterial,
    SphereGeometry,
    type BufferGeometry,
} from 'three';
import { colorize, mergeParts } from '../helpers/vertexGeometry';

/**
 * Colours and features for a toy-proportioned human. Step 05 (Mary, Joseph)
 * and step 08 (shepherds) reuse this with different specs; the geometry stays
 * identical so every human shares the same motion language.
 */
export interface ToyFigureSpec {
    /** Main body colour (robe). */
    robe: string;
    /** Belt / scarf accent. */
    trim: string;
    /** Apron colour, or null for no apron. */
    apron: string | null;
    skin: string;
    /** Hair / hat colour for bare heads. */
    hair: string;
    /** Hat colour, or null for a bare head. */
    hat: string | null;
    /** Beard colour, or null for a clean-shaven face. */
    beard: string | null;
    /** Keeps per-vertex colour jitter stable per figure. */
    seed?: number;
    /** Uniform scale; keep figures toy-small next to the 0.46-high cottages. */
    scale?: number;
}

export interface ToyFigureRig {
    /** Bob and sway this group; world movement happens on its parent. */
    visual: Group;
    body: Group;
    arms: { left: Group; right: Group };
    legs: { left: Group; right: Group };
    /** Per-rig multiplier on the shared arm swing (default 1). */
    armSwingScale?: number;
    /** Per-rig multiplier on the shared leg swing (default 1). */
    legSwingScale?: number;
}

const material = new MeshLambertMaterial({ vertexColors: true });

function part(geometry: BufferGeometry): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    return mesh;
}

function limb(geometry: BufferGeometry, pivotX: number, pivotY: number, arm: boolean): Group {
    const pivot = new Group();
    pivot.position.set(pivotX, pivotY, 0);
    pivot.add(part(geometry));
    // Arms rest slightly away from the robe so the silhouette reads at zoom.
    if (arm) pivot.rotation.z = pivotX > 0 ? -0.14 : 0.14;
    return pivot;
}

/**
 * Builds the placeholder figure: big head, robe, apron, stubby limbs.
 * Model faces +Z; origin sits between the feet at ground level.
 */
export function createToyFigure(spec: ToyFigureSpec): ToyFigureRig {
    const salt = spec.seed ?? 0;
    const bodyParts: BufferGeometry[] = [];

    const robe = new CylinderGeometry(0.095, 0.165, 0.29, 8);
    robe.translate(0, 0.225, 0);
    bodyParts.push(colorize(robe, spec.robe, 0.08, salt + 1));

    const sash = new CylinderGeometry(0.15, 0.156, 0.032, 8);
    sash.translate(0, 0.25, 0);
    bodyParts.push(colorize(sash, spec.trim, 0.05, salt + 2));

    if (spec.apron) {
        const apron = new BoxGeometry(0.19, 0.19, 0.028);
        apron.translate(0, 0.19, 0.115);
        bodyParts.push(colorize(apron, spec.apron, 0.05, salt + 3));
    }

    const head = new SphereGeometry(0.1, 12, 10);
    head.translate(0, 0.445, 0);
    bodyParts.push(colorize(head, spec.skin, 0.06, salt + 4));

    const nose = new SphereGeometry(0.021, 6, 5);
    nose.translate(0, 0.435, 0.098);
    bodyParts.push(colorize(nose, spec.skin, 0, salt + 5));

    const eyes = [-0.036, 0.036];
    for (const x of eyes) {
        const eye = new SphereGeometry(0.013, 6, 5);
        eye.translate(x, 0.462, 0.09);
        bodyParts.push(colorize(eye, '#2a2320', 0, salt + 6));
    }

    if (spec.beard) {
        const beard = new SphereGeometry(0.082, 10, 8);
        beard.scale(1, 0.85, 0.72);
        beard.translate(0, 0.385, 0.05);
        bodyParts.push(colorize(beard, spec.beard, 0.09, salt + 7));
    } else {
        const hair = new SphereGeometry(0.102, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
        hair.translate(0, 0.45, -0.012);
        bodyParts.push(colorize(hair, spec.hair, 0.01, salt + 8));
    }

    if (spec.hat) {
        const brim = new CylinderGeometry(0.107, 0.112, 0.045, 10);
        brim.translate(0, 0.522, 0);
        bodyParts.push(colorize(brim, spec.hat, 0.04, salt + 9));

        const dome = new SphereGeometry(0.096, 10, 8);
        dome.scale(1, 0.62, 1);
        dome.translate(0, 0.535, 0);
        bodyParts.push(colorize(dome, spec.hat, 0.05, salt + 10));
    }

    const body = new Group();
    body.add(part(mergeParts(bodyParts)));

    const sleeve = (side: number): BufferGeometry => {
        const parts: BufferGeometry[] = [];
        const arm = new CylinderGeometry(0.032, 0.038, 0.17, 6);
        arm.translate(0, -0.085, 0);
        parts.push(colorize(arm, spec.robe, 0.05, salt + 11 + side));
        const hand = new SphereGeometry(0.034, 8, 6);
        hand.translate(0, -0.19, 0);
        parts.push(colorize(hand, spec.skin, 0.04, salt + 13 + side));
        return mergeParts(parts);
    };

    const leg = (side: number): BufferGeometry => {
        const parts: BufferGeometry[] = [];
        const shin = new CylinderGeometry(0.04, 0.045, 0.11, 6);
        shin.translate(0, -0.055, 0);
        parts.push(colorize(shin, spec.trim, 0.05, salt + 15 + side));
        const boot = new BoxGeometry(0.07, 0.05, 0.1);
        boot.translate(0, -0.09, 0.012);
        parts.push(colorize(boot, '#33281f', 0.04, salt + 17 + side));
        return mergeParts(parts);
    };

    const arms = {
        left: limb(sleeve(0), -0.145, 0.345, true),
        right: limb(sleeve(1), 0.145, 0.345, true),
    };
    const legs = {
        left: limb(leg(0), -0.055, 0.115, false),
        right: limb(leg(1), 0.055, 0.115, false),
    };

    const visual = new Group();
    visual.scale.setScalar(spec.scale ?? 1);
    visual.add(body, arms.left, arms.right, legs.left, legs.right);

    return { visual, body, arms, legs };
}
