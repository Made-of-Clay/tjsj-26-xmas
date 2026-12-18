import { Raycaster, Vector2, type Object3D, type Scene } from 'three';
import { config } from '../config';
import { getTask, getTasks } from '../tasks/taskStore';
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
    /** User manually panned/zoomed the camera (not programmatic focus). */
    'camera-manipulated': void;
}

interface PointerRecord {
    startX: number;
    startY: number;
    x: number;
    y: number;
    startedAt: number;
    moved: boolean;
    button: number;
    pointerType: string;
}

const WHEEL_LINE_PX = 16;

function isPanButton(button: number): boolean {
    return button === 1 || button === 2;
}

/**
 * Pointer + wheel + keyboard input for the world.
 *
 * Picking convention: any clickable object sets `userData.pickable = true`.
 * Tile meshes carry `userData.cell`; task objects carry `userData.taskId`.
 *
 * A tap is a pointer that travels less than `config.input.tapSlopPx` and lasts
 * under `config.input.tapMaxMs`. Right/middle mouse drags pan; two-finger
 * touch drags pan+zoom (map-style). WASD/arrows pan.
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
    #pinch: { distance: number; zoom: number; centerX: number; centerY: number } | null = null;
    #mousePanPointer: number | null = null;
    #lastPanX = 0;
    #lastPanY = 0;
    #keys = new Set<string>();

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
        canvas.addEventListener('contextmenu', this.#onContextMenu);
        window.addEventListener('keydown', this.#onKeyDown);
        window.addEventListener('keyup', this.#onKeyUp);
        window.addEventListener('blur', this.#onBlur);
    }

    /** Rebuild the pickable list after a world (re)generation. */
    setWorldRoot(root: Object3D | null): void {
        this.#pickables = [];
        root?.traverse((object) => {
            if (object.userData.pickable === true) this.#pickables.push(object);
        });
        this.#setHover(null);
    }

    update(dt = 0): void {
        this.#highlight.update(performance.now());
        this.#updateKeyboardPan(dt);
    }

    get highlight(): TileHighlight {
        return this.#highlight;
    }

    dispose(): void {
        const canvas = this.#canvas;
        canvas.removeEventListener('pointerdown', this.#onPointerDown);
        canvas.removeEventListener('pointermove', this.#onPointerMove);
        canvas.removeEventListener('pointerup', this.#onPointerUp);
        canvas.removeEventListener('pointercancel', this.#onPointerCancel);
        canvas.removeEventListener('pointerleave', this.#onPointerLeave);
        canvas.removeEventListener('wheel', this.#onWheel);
        canvas.removeEventListener('contextmenu', this.#onContextMenu);
        window.removeEventListener('keydown', this.#onKeyDown);
        window.removeEventListener('keyup', this.#onKeyUp);
        window.removeEventListener('blur', this.#onBlur);
        this.#scene.remove(this.#highlight.root);
        this.#highlight.dispose();
    }

    #onPointerDown = (event: PointerEvent): void => {
        if (event.pointerType === 'mouse' && event.button !== 0 && !isPanButton(event.button)) {
            return;
        }

        this.#canvas.setPointerCapture(event.pointerId);
        this.#pointers.set(event.pointerId, {
            startX: event.clientX,
            startY: event.clientY,
            x: event.clientX,
            y: event.clientY,
            startedAt: performance.now(),
            moved: false,
            button: event.button,
            pointerType: event.pointerType,
        });

        if (event.pointerType === 'mouse' && isPanButton(event.button)) {
            this.#mousePanPointer = event.pointerId;
            this.#lastPanX = event.clientX;
            this.#lastPanY = event.clientY;
            this.#setHover(null);
            return;
        }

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

        if (this.#mousePanPointer === event.pointerId && record) {
            if (record.moved) {
                this.#camera.panByPixels(
                    event.clientX - this.#lastPanX,
                    event.clientY - this.#lastPanY,
                );
                this.events.emit('camera-manipulated', undefined);
            }
            this.#lastPanX = event.clientX;
            this.#lastPanY = event.clientY;
            return;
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
        if (this.#mousePanPointer === event.pointerId) {
            this.#mousePanPointer = null;
        }
        if (this.#pointers.size < 2) this.#pinch = null;

        // After a pinch, the finger that stays down must not become a tap.
        if (this.#pointers.size === 1) {
            const remaining = [...this.#pointers.values()][0];
            remaining.moved = true;
            // Reset pan baseline so a stray move doesn't jump.
            this.#lastPanX = remaining.x;
            this.#lastPanY = remaining.y;
        }

        // Mouse pan (right/middle) never counts as a tap.
        if (record.pointerType === 'mouse' && isPanButton(record.button)) {
            return;
        }

        const isTap =
            this.#pointers.size === 0 &&
            !record.moved &&
            performance.now() - record.startedAt <= config.input.tapMaxMs;
        if (isTap) this.#tap(event.clientX, event.clientY, event.pointerType === 'mouse');
    };

    #onPointerCancel = (event: PointerEvent): void => {
        this.#pointers.delete(event.pointerId);
        if (this.#mousePanPointer === event.pointerId) this.#mousePanPointer = null;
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
        this.events.emit('camera-manipulated', undefined);
        if (this.#pointers.size === 0) {
            this.#setHover(this.#pick(event.clientX, event.clientY));
        }
    };

    #onContextMenu = (event: MouseEvent): void => {
        event.preventDefault();
    };

    #onKeyDown = (event: KeyboardEvent): void => {
        const target = event.target as HTMLElement | null;
        if (
            target &&
            (target.tagName === 'INPUT' ||
                target.tagName === 'TEXTAREA' ||
                target.isContentEditable)
        ) {
            return;
        }
        const key = event.key.toLowerCase();
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
            this.#keys.add(key);
        }
    };

    #onKeyUp = (event: KeyboardEvent): void => {
        this.#keys.delete(event.key.toLowerCase());
    };

    #onBlur = (): void => {
        this.#keys.clear();
    };

    #updateKeyboardPan(dt: number): void {
        if (dt <= 0 || this.#keys.size === 0) return;
        let x = 0;
        let y = 0;
        if (this.#keys.has('a') || this.#keys.has('arrowleft')) x -= 1;
        if (this.#keys.has('d') || this.#keys.has('arrowright')) x += 1;
        if (this.#keys.has('w') || this.#keys.has('arrowup')) y += 1;
        if (this.#keys.has('s') || this.#keys.has('arrowdown')) y -= 1;
        if (x === 0 && y === 0) return;
        const len = Math.hypot(x, y) || 1;
        // Scale pixel-equivalent pan from world speed.
        const width = Math.max(1, this.#canvas.clientWidth);
        const worldPerPixel =
            (this.#camera.instance.right - this.#camera.instance.left) /
            (this.#camera.instance.zoom * width);
        const pixelsPerWorld = worldPerPixel > 0 ? 1 / worldPerPixel : 60;
        const speed = config.camera.panKeySpeed * dt * pixelsPerWorld;
        this.#camera.panByPixels(-(x / len) * speed, (y / len) * speed);
        this.events.emit('camera-manipulated', undefined);
    }

    #beginPinch(): void {
        const [first, second] = [...this.#pointers.values()];
        first.moved = true;
        second.moved = true;
        this.#pinch = {
            distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
            zoom: this.#camera.zoom,
            centerX: (first.x + second.x) / 2,
            centerY: (first.y + second.y) / 2,
        };
        this.#setHover(null);
    }

    #updatePinch(): void {
        if (!this.#pinch) return;
        const [first, second] = [...this.#pointers.values()];
        if (!first || !second) return;
        const distance = Math.hypot(first.x - second.x, first.y - second.y);
        const centerX = (first.x + second.x) / 2;
        const centerY = (first.y + second.y) / 2;
        // Pan by centroid movement, zoom by distance ratio (map-style).
        this.#camera.panByPixels(centerX - this.#pinch.centerX, centerY - this.#pinch.centerY);
        this.#camera.setZoom(this.#pinch.zoom * (distance / this.#pinch.distance));
        this.events.emit('camera-manipulated', undefined);
        this.#pinch.centerX = centerX;
        this.#pinch.centerY = centerY;
        this.#pinch.distance = Math.max(1, distance);
        this.#pinch.zoom = this.#camera.zoom;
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
            // Ignore completed objects: they may still be rendered (lit torches)
            // or hidden (cleared snow/brambles) and must not swallow tile clicks.
            if (nodeTask && !taskId) {
                const task = getTask(nodeTask);
                if (task && task.state === 'pending') taskId = nodeTask;
            }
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
