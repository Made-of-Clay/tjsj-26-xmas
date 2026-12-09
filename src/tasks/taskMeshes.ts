import type { BufferGeometry } from 'three';
import {
    ConeGeometry,
    CylinderGeometry,
    Group,
    IcosahedronGeometry,
    Mesh,
    MeshLambertMaterial,
    SphereGeometry,
} from 'three';
import { colorize, mergeParts } from '../helpers/vertexGeometry';
import { cellToWorld } from '../world/grid';
import type { WorldGrid } from '../world/types';
import type { Task } from './types';

const PALETTE = {
    snow: '#eef4ff',
    snowShade: '#d6e1f2',
    brambleTwig: '#4b3a2a',
    brambleLeaf: '#2f4a3c',
    post: '#3a3f4a',
    cap: '#5c4433',
    glass: '#2a2f38',
};

export interface TaskObject {
    task: Task;
    /** Root group carrying `userData.pickable` / `taskId` / `cell`. */
    root: Group;
    /** Lamp heads only: swap the material to emissive when lit. */
    glass?: Mesh;
}

function snowPileGeometry(): BufferGeometry {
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

function brambleGeometry(): BufferGeometry {
    const parts: Array<ReturnType<typeof colorize>> = [];
    for (let index = 0; index < 5; index++) {
        const angle = (index / 5) * Math.PI * 2;
        const twig = new CylinderGeometry(0.015, 0.03, 0.34, 4);
        twig.translate(0, 0.17, 0);
        twig.rotateZ(0.5 + (index % 3) * 0.2);
        twig.rotateY(angle);
        parts.push(colorize(twig, PALETTE.brambleTwig, 0.1, index));
    }
    const clump = new IcosahedronGeometry(0.18, 0);
    clump.scale(1.2, 0.6, 1.2);
    clump.translate(0, 0.08, 0);
    parts.push(colorize(clump, PALETTE.brambleLeaf, 0.15));
    return mergeParts(parts);
}

function lampPostGeometry(): BufferGeometry {
    const post = new CylinderGeometry(0.03, 0.045, 0.72, 6);
    post.translate(0, 0.36, 0);
    const cap = new ConeGeometry(0.11, 0.1, 6);
    cap.translate(0, 0.86, 0);
    const base = new CylinderGeometry(0.08, 0.1, 0.04, 6);
    base.translate(0, 0.02, 0);
    return mergeParts([
        colorize(post, PALETTE.post),
        colorize(cap, PALETTE.cap),
        colorize(base, PALETTE.post),
    ]);
}

/** One shared material per kind; lamp glass is cloned per lamp so each lights alone. */
export function createTaskObjects(
    world: WorldGrid,
    tasks: Task[],
): {
    group: Group;
    objects: Map<string, TaskObject>;
} {
    const group = new Group();
    group.name = 'tasks';
    const objects = new Map<string, TaskObject>();

    const sharedGeometry = {
        snow: snowPileGeometry(),
        bramble: brambleGeometry(),
        lamp: lampPostGeometry(),
    };
    const glassGeometry = new SphereGeometry(0.075, 8, 6);

    for (const task of tasks) {
        const root = new Group();
        root.name = task.id;
        root.userData.pickable = true;
        root.userData.taskId = task.id;
        root.userData.cell = { ...task.cell };
        root.rotation.y = task.yaw;
        root.scale.setScalar(task.scale);

        if (task.kind === 'lamp') {
            const post = new Mesh(
                sharedGeometry.lamp,
                new MeshLambertMaterial({ vertexColors: true }),
            );
            post.castShadow = true;
            const glassMaterial = new MeshLambertMaterial({ color: PALETTE.glass });
            const glass = new Mesh(glassGeometry, glassMaterial);
            glass.position.y = 0.75;
            glass.name = `${task.id}-glass`;
            root.add(post, glass);
            objects.set(task.id, { task, root, glass });
        } else {
            const mesh = new Mesh(
                task.kind === 'snow' ? sharedGeometry.snow : sharedGeometry.bramble,
                new MeshLambertMaterial({ vertexColors: true }),
            );
            mesh.castShadow = true;
            root.add(mesh);
            objects.set(task.id, { task, root });
        }

        const centre = cellToWorld(world, task.cell);
        root.position.set(centre.x, 0, centre.z);
        group.add(root);
    }

    return { group, objects };
}
