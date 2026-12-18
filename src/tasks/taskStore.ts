import { Emitter } from '../input/events';
import type { Task } from './types';

export type GameState = 'playing' | 'complete';

export interface TaskEvents {
    'task-completed': Task;
    /** Every core task (snow, brambles, lamps) is done — step 05's cue. */
    'all-tasks-complete': void;
}

let tasks: Task[] = [];
let gameState: GameState = 'playing';
const events = new Emitter<TaskEvents>();

export const taskEvents = events;

/** Swap the whole registry (world generation / reroll). Resets the game state. */
export function setTasks(next: Task[]): void {
    tasks = next.map((task) => ({ ...task, state: 'pending' as const }));
    gameState = 'playing';
}

export function getTasks(): readonly Task[] {
    return tasks;
}

export function getTask(id: string): Task | undefined {
    return tasks.find((task) => task.id === id);
}

export function getGameState(): GameState {
    return gameState;
}

/** Pending tasks block walking (player must clear them before stepping on). */
export function isCellBlockedByPendingTask(x: number, z: number): boolean {
    return tasks.some((task) => task.state === 'pending' && task.cell.x === x && task.cell.z === z);
}

/** True when the villager stands on or beside the task cell (click-while-there). */
export function isTaskReachable(villagerCell: { x: number; z: number }, task: Task): boolean {
    const dx = Math.abs(villagerCell.x - task.cell.x);
    const dz = Math.abs(villagerCell.z - task.cell.z);
    return Math.max(dx, dz) <= 1;
}

/** Mark a task done. Emits `task-completed`, then `all-tasks-complete` on the last one. */
export function completeTask(id: string): Task | null {
    if (gameState === 'complete') return null;
    const task = getTask(id);
    if (!task || task.state === 'done') return null;

    task.state = 'done';
    events.emit('task-completed', task);

    if (tasks.every((entry) => entry.state === 'done')) {
        gameState = 'complete';
        events.emit('all-tasks-complete', undefined);
    }
    return task;
}

export interface TaskCounts {
    done: number;
    total: number;
    snow: { done: number; total: number };
    lamps: { done: number; total: number };
}

export function getTaskCounts(): TaskCounts {
    const done = tasks.filter((task) => task.state === 'done');
    return {
        done: done.length,
        total: tasks.length,
        snow: {
            done: done.filter((task) => task.kind === 'snow').length,
            total: tasks.filter((task) => task.kind === 'snow').length,
        },
        lamps: {
            done: done.filter((task) => task.kind === 'lamp').length,
            total: tasks.filter((task) => task.kind === 'lamp').length,
        },
    };
}
