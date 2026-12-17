import { Raycaster, Vector2, type Object3D, type Scene } from 'three';
import { config } from '../config';
import { getTasks } from '../tasks/taskStore';
import type { ProjectCamera } from '../ProjectCamera';
import { cellAt, cellToWorld } from '../world/grid';
import type { GridCell, Vec2 } from '../world/types';
import { getWorld, hasWorld } from '../world/worldStore';
import { Emitter } from './events';
import { TileHighlight } from './TileHighlight';

/** A picked tile, with the id of the task object on it (if any). */
export interface InputTarget {
    cell: GridCell;
    taskId: string | null;
}

export interface InputEventMap {
    'hover-changed': InputTarget | null;
    /** Emitted for plain tiles; task hits emit `task-clicked` instead. */
    'tile-clicked': InputTarget;
    'task-clicked': InputTarget & { taskId: string };
}

interface PointerRecord {
    startX: number;
    startY: number;
    x: number;
    y: number;
    startedAt: number;
    moved: boolean;
}

const WHEEL_LINE_PX = 16;

/**
 * Pointer + wheel input for the world.
 *
 * Picking convention for later steps: any object that should be clickable sets
 * `userData.pickable = true`. Tile meshes carry `userData.cell`; task objects
 * carry `userData.taskId` (and `userData.cell`) on their root, so clicks on any
 * child mesh resolve to the same task.
 *
 * A tap is a pointer that travels less than `config.input.tapSlopPx` and lasts under
 * `config.input.tapMaxMs`; two-finger gestures zoom and never count as taps.
 */
export class WorldInput {
    readonly events = new Emitter<InputEventMap>();
    #canvas: HTMLCanvasElement;
    #camera: ProjectCamera;
    #scene: Scene;
    #highlight = new TileHighlight();
    #raycaster = new Raycaster();
    #ndc = new Vector2();
    #pointers = new Map<number, PointerRecord>();
    #pickables: Object3D[] = [];
    #hoverKey: string | null = null;
    #pinch: { distance: number; zoom: number } | null = null;

    constructor(canvas: HTMLCanvasElement, camera: ProjectCamera, scene: Scene) {
        this.#canvas = canvas;
        this.#camera = camera;
        this.#scene = scene;
        scene.add(this.#highlight.root);

        canvas.addEventListener('pointerdown', this.#onPointerDown);
        canvas.addEventListener('pointermove', this.#onPointerMove);
        canvas.addEventListener('pointerup', this.#onPointerUp);
        canvas.addEventListener('pointercancel', this.#onPointerCancel);
        canvas.addEventListener('pointerleave', this.#onPointerLeave);
        canvas.addEventListener('wheel', this.#onWheel, { passive: false });
    }

    /** Rebuild the pickable list after a world (re)generation. */
    setWorldRoot(root: Object3D | null): void {
        this.#pickables = [];
        root?.traverse((object) => {
            if (object.userData.pickable === true) this.#pickables.push(object);
        });
        this.#setHover(null);
    }

    update(): void {
        this.#highlight.update(performance.now());
    }

    dispose(): void {
        const canvas = this.#canvas;
        canvas.removeEventListener('pointerdown', this.#onPointerDown);
        canvas.removeEventListener('pointermove', this.#onPointerMove);
        canvas.removeEventListener('pointerup', this.#onPointerUp);
        canvas.removeEventListener('pointercancel', this.#onPointerCancel);
        canvas.removeEventListener('pointerleave', this.#onPointerLeave);
        canvas.removeEventListener('wheel', this.#onWheel);
        this.#scene.remove(this.#highlight.root);
        this.#highlight.dispose();
    }

    #onPointerDown = (event: PointerEvent): void => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;

        this.#canvas.setPointerCapture(event.pointerId);
        this.#pointers.set(event.pointerId, {
            startX: event.clientX,
            startY: event.clientY,
            x: event.clientX,
            y: event.clientY,
            startedAt: performance.now(),
            moved: false,
        });

        if (this.#pointers.size === 1) {
            // Touch has no persistent hover; a mouse click keeps it under the cursor.
            if (event.pointerType !== 'mouse') this.#setHover(null);
        } else if (this.#pointers.size === 2) {
            this.#beginPinch();
        }
    };

    #onPointerMove = (event: PointerEvent): void => {
        const record = this.#pointers.get(event.pointerId);
        if (record) {
            record.x = event.clientX;
            record.y = event.clientY;
            const travel = Math.hypot(record.x - record.startX, record.y - record.startY);
            if (travel > config.input.tapSlopPx) record.moved = true;
        }

        if (this.#pointers.size >= 2) {
            this.#updatePinch();
            return;
        }
        if (record) return;
        if (event.pointerType !== 'mouse' || event.buttons !== 0) return;

        this.#setHover(this.#pick(event.clientX, event.clientY));
    };

    #onPointerUp = (event: PointerEvent): void => {
        const record = this.#pointers.get(event.pointerId);
        if (!record) return;

        this.#pointers.delete(event.pointerId);
        if (this.#pointers.size < 2) this.#pinch = null;

        // After a pinch, the finger that stays down must not become a tap.
        if (this.#pointers.size === 1) {
            const remaining = [...this.#pointers.values()][0];
            remaining.moved = true;
        }

        const isTap =
            this.#pointers.size === 0 &&
            !record.moved &&
            performance.now() - record.startedAt <= config.input.tapMaxMs;
        if (isTap) this.#tap(event.clientX, event.clientY, event.pointerType === 'mouse');
    };

    #onPointerCancel = (event: PointerEvent): void => {
        this.#pointers.delete(event.pointerId);
        if (this.#pointers.size < 2) this.#pinch = null;
        this.#setHover(null);
    };

    #onPointerLeave = (): void => {
        if (this.#pointers.size > 0) return;
        this.#setHover(null);
    };

    #onWheel = (event: WheelEvent): void => {
        event.preventDefault();
        const unit =
            event.deltaMode === 1
                ? WHEEL_LINE_PX
                : event.deltaMode === 2
                  ? this.#canvas.clientHeight
                  : 1;
        this.#camera.zoomBy(Math.exp(-event.deltaY * unit * config.camera.wheelZoomSpeed));
        if (this.#pointers.size === 0) {
            this.#setHover(this.#pick(event.clientX, event.clientY));
        }
    };

    #beginPinch(): void {
        const [first, second] = [...this.#pointers.values()];
        first.moved = true;
        second.moved = true;
        this.#pinch = {
            distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
            zoom: this.#camera.zoom,
        };
        this.#setHover(null);
    }

    #updatePinch(): void {
        if (!this.#pinch) return;
        const [first, second] = [...this.#pointers.values()];
        if (!first || !second) return;
        const distance = Math.hypot(first.x - second.x, first.y - second.y);
        this.#camera.setZoom(this.#pinch.zoom * (distance / this.#pinch.distance));
    }

    #tap(clientX: number, clientY: number, restoreHover: boolean): void {
        const target = this.#pick(clientX, clientY);
        if (!target) return;

        this.#highlight.flash(cellToWorld(getWorld(), target.cell));
        if (target.taskId) {
            this.events.emit('task-clicked', { cell: target.cell, taskId: target.taskId });
        } else {
            this.events.emit('tile-clicked', { cell: target.cell, taskId: null });
        }
        if (restoreHover) this.#setHover(target);
    }

    #setHover(target: InputTarget | null): void {
        const key = target ? `${target.cell.x},${target.cell.z},${target.taskId ?? ''}` : null;
        if (key === this.#hoverKey) return;
        this.#hoverKey = key;

        if (target) {
            this.#highlight.setHover(cellToWorld(getWorld(), target.cell));
        } else {
            this.#highlight.setHover(null);
        }
        this.events.emit('hover-changed', target);
    }

    #pick(clientX: number, clientY: number): InputTarget | null {
        if (!hasWorld() || this.#pickables.length === 0) return null;

        const rect = this.#canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return null;

        this.#ndc.set(
            ((clientX - rect.left) / rect.width) * 2 - 1,
            -((clientY - rect.top) / rect.height) * 2 + 1,
        );
        this.#raycaster.setFromCamera(this.#ndc, this.#camera.instance);

        const intersections = this.#raycaster.intersectObjects(this.#pickables, true);
        let tileTarget: InputTarget | null = null;
        for (const intersection of intersections) {
            const target = this.#resolve(intersection.object);
            if (!target) continue;
            if (target.taskId) return target;
            tileTarget ??= target;
        }
        return tileTarget;
    }

    #resolve(object: Object3D): InputTarget | null {
        const world = getWorld();
        let taskId: string | null = null;
        let node: Object3D | null = object;

        while (node) {
            const spot = node.userData.cell as Vec2 | undefined;
            const nodeTask = node.userData.taskId as string | undefined;
            if (nodeTask && !taskId) taskId = nodeTask;
            if (spot) {
                const cell = cellAt(world, spot.x, spot.z);
                // The torch mesh is tiny: also treat a click on its whole tile
                // as a click on the pending task standing there.
                if (!taskId) {
                    const task = getTasks().find(
                        (entry) =>
                            entry.state === 'pending' &&
                            entry.cell.x === cell.x &&
                            entry.cell.z === cell.z,
                    );
                    if (task) taskId = task.id;
                }
                return { cell, taskId };
            }
            node = node.parent;
        }
        return null;
    }
}
