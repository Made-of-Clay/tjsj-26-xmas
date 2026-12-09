import type { Vec2 } from '../world/types';

export type TaskKind = 'snow' | 'bramble' | 'lamp';

export type TaskState = 'pending' | 'done';

/** One scattered task object, pure data like `WorldGrid`. */
export interface Task {
    id: string;
    kind: TaskKind;
    /** Cell the task occupies (clicks and arrivals resolve through it). */
    cell: Vec2;
    /** Cosmetic scatter variation. */
    yaw: number;
    scale: number;
    state: TaskState;
}
