import type { WorldGrid } from './types';

let current: WorldGrid | null = null;

export function setWorld(world: WorldGrid): void {
    current = world;
}

export function hasWorld(): boolean {
    return current !== null;
}

export function getWorld(): WorldGrid {
    if (!current) throw new Error('[world] no world has been generated yet');
    return current;
}
