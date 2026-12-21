import { Group, Mesh } from 'three';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { buildTaskModel, makeTaskGeometries } from '../models/modelFactories';
import { cellToWorld } from '../world/grid';
import type { WorldGrid } from '../world/types';
import type { Task } from './types';

export interface TaskObject {
    task: Task;
    /** Root group carrying `userData.pickable` / `taskId` / `cell`. */
    root: Group;
    /** Torch head only: the body keeps its dark material when lit. */
    glass?: Mesh;
}

/** Shared geometry/materials; lit torch heads get their own flame material in effects.ts. */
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

    // Build geometry once through the same factory the model preview uses.
    const geometries = makeTaskGeometries();
    const sharedBodyMaterial = new MeshLambertNodeMaterial({ vertexColors: true });
    const sharedHeadMaterial = new MeshLambertNodeMaterial({ vertexColors: true });
    const sharedPropMaterial = new MeshLambertNodeMaterial({ vertexColors: true });

    for (const task of tasks) {
        const kind = task.kind === 'lamp' ? 'torch' : task.kind;
        const model = buildTaskModel({
            kind,
            geometries,
            material: kind === 'torch' ? sharedBodyMaterial : sharedPropMaterial,
            headMaterial: kind === 'torch' ? sharedHeadMaterial : undefined,
            id: task.id,
            yaw: task.yaw,
            scale: task.scale,
        });
        const root = model.group;

        root.userData.pickable = true;
        root.userData.taskId = task.id;
        root.userData.cell = { ...task.cell };

        const centre = cellToWorld(world, task.cell);
        root.position.set(centre.x, 0, centre.z);
        group.add(root);

        objects.set(task.id, { task, root, glass: model.head });
    }

    return { group, objects };
}
