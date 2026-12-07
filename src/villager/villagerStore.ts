import type { Villager } from './Villager';

let current: Villager | null = null;

export function setVillager(villager: Villager): void {
    current = villager;
}

export function hasVillager(): boolean {
    return current !== null;
}

/** Steps 04/05 read the shared villager through this instance. */
export function getVillager(): Villager {
    if (!current) throw new Error('[villager] the villager has not been created yet');
    return current;
}
