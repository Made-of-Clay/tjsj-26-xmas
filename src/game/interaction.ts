import { cellAt, inBounds } from '../world/grid';
import { getWorld } from '../world/worldStore';
import { isCellBlockedByPendingTask } from '../tasks/taskStore';
import type { Task } from '../tasks/types';
import type { Vec2 } from '../world/types';

function key(cell: Vec2): string {
    return `${cell.x},${cell.z}`;
}

function isSameCell(a: Vec2, b: Vec2): boolean {
    return a.x === b.x && a.z === b.z;
}

/**
 * Valid stand spots for interacting with a task: 8-neighborhood, walkable,
 * not a building, not occupied by a pending task (including the task's own
 * tile — you can't stand on a snow pile to shovel it).
 */
export function getStandSpots(task: Task): Vec2[] {
    const world = getWorld();
    const spots: Vec2[] = [];
    for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dz === 0) continue;
            const x = task.cell.x + dx;
            const z = task.cell.z + dz;
            if (!inBounds(world.size, x, z)) continue;
            const cell = cellAt(world, x, z);
            if (!cell.walkable || cell.building) continue;
            if (isCellBlockedByPendingTask(x, z)) continue;
            spots.push({ x, z });
        }
    }
    // stable order for rendering/tests
    spots.sort((a, b) => a.z - b.z || a.x - b.x);
    return spots;
}

export function isStandSpot(task: Task, cell: Vec2): boolean {
    return getStandSpots(task).some((spot) => isSameCell(spot, cell));
}

export function isAdjacentOrOn(a: Vec2, b: Vec2): boolean {
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) <= 1;
}

export { isSameCell as isSameCellPos, key as cellKey };
