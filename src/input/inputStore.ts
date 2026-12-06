import type { WorldInput } from './WorldInput';

let current: WorldInput | null = null;

export function setWorldInput(input: WorldInput): void {
    current = input;
}

export function hasWorldInput(): boolean {
    return current !== null;
}

/** Steps 03+ subscribe to pointer events through this instance. */
export function getWorldInput(): WorldInput {
    if (!current) throw new Error('[input] world input has not been created yet');
    return current;
}
