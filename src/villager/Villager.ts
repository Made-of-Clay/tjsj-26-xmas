import { Group, MathUtils } from 'three';
import { config } from '../config';
import { Emitter } from '../input/events';
import { cellAt, cellToWorld, findWalkPath, neighboursOf, worldToCell } from '../world/grid';
import { isCellBlockedByPendingTask } from '../tasks/taskStore';
import { getWorld } from '../world/worldStore';
import type { Dir, GridCell, Vec2, WorldGrid } from '../world/types';
import { createToyFigure, type ToyFigureRig, type ToyFigureSpec } from './toyFigure';

export interface VillagerArrival {
    /** Cell the villager now stands on. */
    cell: Vec2;
    facing: Dir;
    /** Cell the player asked for (task or tile); null for a plain walk. */
    target: Vec2 | null;
    /** Set when the walk was started with `moveAdjacentTo` for a task. */
    taskId: string | null;
}

export interface VillagerMoveResult {
    started: boolean;
    /** Tile steps in the path (0 when already there / no-op). */
    steps: number;
    reason?: 'same-cell' | 'blocked' | 'no-path';
}

export interface VillagerFacing {
    cell: Vec2;
    dir: Dir;
}

export interface VillagerPathStarted {
    path: Vec2[];
    target: Vec2;
    taskId: string | null;
}

export interface VillagerEventMap {
    arrived: VillagerArrival;
    facing: VillagerFacing;
    'path-started': VillagerPathStarted;
}

export interface TaskSpot {
    cell: Vec2;
    taskId?: string;
}

interface ArrivalRequest {
    approach: Vec2;
    target: Vec2;
    taskId: string | null;
}

interface Route {
    points: Vec2[];
    /** Arc length at each point, starting at 0. */
    cumulative: number[];
    length: number;
}

const YAW_BY_DIR: Record<Dir, number> = {
    0: Math.PI,
    1: Math.PI / 2,
    2: 0,
    3: -Math.PI / 2,
};

/** Bearded innkeeper (player avatar), per `player-avatar.jpg`. */
const VILLAGER_FIGURE: ToyFigureSpec = {
    robe: '#6d4b3a',
    trim: '#8c3f3f',
    apron: '#e8dcc6',
    skin: '#e6b189',
    hair: '#5a4636',
    hat: '#3f4d63',
    beard: '#d8dde6',
    seed: 3,
    scale: 0.8,
};

function distance(a: Vec2, b: Vec2): number {
    return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Nearest cardinal direction for a travel delta, or null when standing still. */
function directionFromDelta(dx: number, dz: number): Dir | null {
    if (Math.abs(dx) < 1e-5 && Math.abs(dz) < 1e-5) return null;
    if (Math.abs(dx) >= Math.abs(dz)) return dx > 0 ? 1 : 3;
    return dz > 0 ? 2 : 0;
}

function damp(current: number, target: number, rate: number, dt: number): number {
    return current + (target - current) * (1 - Math.exp(-rate * dt));
}

function dampAngle(current: number, target: number, rate: number, dt: number): number {
    const delta = MathUtils.euclideanModulo(target - current + Math.PI, Math.PI * 2) - Math.PI;
    return current + delta * (1 - Math.exp(-rate * dt));
}

/** Replace sharp grid corners with short quadratic cuts so movement reads smooth. */
function roundCorners(points: Vec2[], radius: number): Vec2[] {
    if (points.length < 3) return points.map((point) => ({ ...point }));

    const result: Vec2[] = [{ ...points[0] }];
    for (let index = 1; index < points.length - 1; index++) {
        const previous = points[index - 1];
        const corner = points[index];
        const next = points[index + 1];
        const inLength = distance(previous, corner);
        const outLength = distance(corner, next);
        if (inLength < 1e-5 || outLength < 1e-5) continue;

        const inX = (corner.x - previous.x) / inLength;
        const inZ = (corner.z - previous.z) / inLength;
        const outX = (next.x - corner.x) / outLength;
        const outZ = (next.z - corner.z) / outLength;
        const dot = inX * outX + inZ * outZ;

        // Straight or doubling back: no meaningful corner to round.
        if (dot > 0.9995 || dot < -0.995) {
            result.push({ ...corner });
            continue;
        }

        const cut = Math.min(radius, inLength * 0.45, outLength * 0.45);
        const start = { x: corner.x - inX * cut, z: corner.z - inZ * cut };
        const end = { x: corner.x + outX * cut, z: corner.z + outZ * cut };
        result.push(start);
        for (const t of [0.25, 0.5, 0.75]) {
            const inverse = 1 - t;
            result.push({
                x: inverse * inverse * start.x + 2 * inverse * t * corner.x + t * t * end.x,
                z: inverse * inverse * start.z + 2 * inverse * t * corner.z + t * t * end.z,
            });
        }
        result.push(end);
    }
    result.push({ ...points[points.length - 1] });

    const deduped: Vec2[] = [result[0]];
    for (let index = 1; index < result.length; index++) {
        if (distance(deduped[deduped.length - 1], result[index]) > 1e-6) {
            deduped.push(result[index]);
        }
    }
    return deduped;
}

function buildRoute(points: Vec2[]): Route {
    const rounded = roundCorners(points, config.movement.cornerRadius);
    const cumulative = [0];
    for (let index = 1; index < rounded.length; index++) {
        cumulative.push(cumulative[index - 1] + distance(rounded[index - 1], rounded[index]));
    }
    return { points: rounded, cumulative, length: cumulative[cumulative.length - 1] ?? 0 };
}

function sampleRoute(route: Route, travelled: number): { point: Vec2; dirX: number; dirZ: number } {
    const target = Math.min(route.length, Math.max(0, travelled));
    let index = 1;
    while (index < route.cumulative.length - 1 && route.cumulative[index] < target) index++;

    const from = route.points[index - 1];
    const to = route.points[index] ?? from;
    const segment = route.cumulative[index] - route.cumulative[index - 1];
    const t = segment > 1e-6 ? (target - route.cumulative[index - 1]) / segment : 0;

    return {
        point: { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t },
        dirX: segment > 1e-6 ? (to.x - from.x) / segment : 0,
        dirZ: segment > 1e-6 ? (to.z - from.z) / segment : 0,
    };
}

/**
 * Click-to-move villager: A* over walkable tiles (roads cheap, snow slow),
 * corner-rounded tile-to-tile motion, and toy-like bob/arm-swing animation.
 *
 * Steps 04/05 subscribe to `arrived` / `facing`; `moveAdjacentTo` is the task
 * hook (the villager stops on a walkable tile beside the task and faces it).
 */
export class Villager {
    readonly object = new Group();
    readonly events = new Emitter<VillagerEventMap>();
    #rig: ToyFigureRig;
    #cell: Vec2 = { x: 0, z: 0 };
    #position: Vec2 = { x: 0, z: 0 };
    #route: Route | null = null;
    #arrival: ArrivalRequest | null = null;
    #travelled = 0;
    #speed = 0;
    #yaw = YAW_BY_DIR[2];
    #targetYaw = YAW_BY_DIR[2];
    #facing: Dir = 2;
    #walkPhase = 0;
    #idleTime = 0;
    #movingBlend = 0;

    /**
     * The optional figure spec lets step 05 reuse the walker for Mary/Joseph;
     * pass a prebuilt rig (e.g. the donkey) to keep the same motion system.
     */
    constructor(
        figure: ToyFigureSpec = VILLAGER_FIGURE,
        rig: ToyFigureRig = createToyFigure(figure),
    ) {
        this.object.name = 'villager';
        this.#rig = rig;
        this.object.add(this.#rig.visual);
        this.object.position.y = config.movement.groundOffset;
        this.object.rotation.y = this.#yaw;
    }

    get cell(): Vec2 {
        return { ...this.#cell };
    }

    /** Exposes the rig so other figures (donkey) can add figure-local offsets. */
    get rig(): ToyFigureRig {
        return this.#rig;
    }

    /** Swap the visual figure (e.g. the modelled avatar replacing the placeholder). */
    setRig(rig: ToyFigureRig): void {
        if (rig === this.#rig) return;
        this.object.remove(this.#rig.visual);
        this.#rig = rig;
        this.object.add(rig.visual);
    }

    get facing(): Dir {
        return this.#facing;
    }

    /**
     * Turn to face a cell (e.g. the manger at the end of a cutscene). `immediate`
     * snaps the visual yaw too, for cases where no further update() ticks run.
     */
    faceToward(cell: Vec2, immediate = false): void {
        const dir = directionFromDelta(cell.x - this.#cell.x, cell.z - this.#cell.z);
        if (dir === null) return;
        if (immediate) {
            this.#facing = dir;
            this.#yaw = YAW_BY_DIR[dir];
            this.#targetYaw = YAW_BY_DIR[dir];
        } else {
            this.#setFacing(dir);
        }
        if (this.#route === null) this.#syncTransform(0);
    }

    get isMoving(): boolean {
        return this.#route !== null;
    }

    /** Place the villager on a cell without walking there (world (re)generation). */
    spawn(cell: Vec2, face?: Dir): void {
        const centre = cellToWorld(getWorld(), cell);
        this.#cell = { x: cell.x, z: cell.z };
        this.#position = { x: centre.x, z: centre.z };
        this.#route = null;
        this.#arrival = null;
        this.#travelled = 0;
        this.#speed = 0;
        if (face !== undefined) {
            this.#facing = face;
            this.#yaw = YAW_BY_DIR[face];
            this.#targetYaw = this.#yaw;
        }
        this.#syncTransform(0);
    }

    /**
     * Walk to a walkable, unblocked tile. Returns steps for the command-count
     * (tile-steps) score; blocked/unreachable/same-cell moves are no-ops.
     */
    moveTo(cell: Vec2): VillagerMoveResult {
        const world = getWorld();
        const goal = cellAt(world, cell.x, cell.z);
        const target = { x: goal.x, z: goal.z };

        if (this.#cell.x === goal.x && this.#cell.z === goal.z && !this.#route) {
            return { started: false, steps: 0, reason: 'same-cell' };
        }

        if (!goal.walkable || isCellBlockedByPendingTask(goal.x, goal.z)) {
            return { started: false, steps: 0, reason: 'blocked' };
        }

        const path = findWalkPath(world, this.#cell, target, isCellBlockedByPendingTask);
        if (!path) return { started: false, steps: 0, reason: 'no-path' };
        const steps = Math.max(0, path.length - 1);
        if (steps === 0) {
            this.#cell = { x: target.x, z: target.z };
            return { started: false, steps: 0, reason: 'same-cell' };
        }
        const started = this.#startRoute(path, { approach: target, target, taskId: null });
        return { started, steps: started ? steps : 0, reason: started ? undefined : 'no-path' };
    }

    /** Walk to a walkable tile beside a task, then face it (step 04's hook). */
    moveAdjacentTo(spot: TaskSpot): boolean {
        const world = getWorld();
        const target = cellAt(world, spot.cell.x, spot.cell.z);
        const candidates = neighboursOf(world, target)
            .filter(({ cell }) => cell.walkable && !isCellBlockedByPendingTask(cell.x, cell.z))
            .map(({ cell }) => ({
                cell,
                path: findWalkPath(world, this.#cell, cell, isCellBlockedByPendingTask),
            }))
            .filter((entry): entry is { cell: GridCell; path: GridCell[] } => entry.path !== null)
            .sort((a, b) => {
                const byLength = a.path.length - b.path.length;
                if (byLength !== 0) return byLength;
                return distance(this.#position, a.cell) - distance(this.#position, b.cell);
            });

        const best = candidates[0];
        if (!best) return false;
        return this.#startRoute(best.path, {
            approach: { x: best.cell.x, z: best.cell.z },
            target: { x: target.x, z: target.z },
            taskId: spot.taskId ?? null,
        });
    }

    update(dt: number): void {
        const step = Math.min(Math.max(dt, 0), 0.1);
        this.#idleTime += step;

        if (!this.#route) {
            this.#speed = damp(this.#speed, 0, config.movement.acceleration, step);
            this.#animate(step);
            this.#syncTransform(step);
            return;
        }

        const world = getWorld();
        const current = this.#cellAtPosition(world);
        const limit =
            config.movement.speed *
            (current.surface === 'path' ? 1 : config.movement.snowSpeedFactor);
        this.#speed = damp(this.#speed, limit, config.movement.acceleration, step);
        this.#travelled = Math.min(this.#route.length, this.#travelled + this.#speed * step);

        const sample = sampleRoute(this.#route, this.#travelled);
        this.#position = sample.point;
        this.#walkPhase += this.#speed * config.movement.stridePhasePerUnit * step;

        const under = this.#cellAtPosition(world);
        this.#cell = { x: under.x, z: under.z };
        this.#setTravelFacing(directionFromDelta(sample.dirX, sample.dirZ));

        this.#animate(step);
        this.#syncTransform(step);

        if (this.#travelled >= this.#route.length - 1e-6) this.#completeArrival();
    }

    #startRoute(path: GridCell[], request: ArrivalRequest): boolean {
        const world = getWorld();
        const points: Vec2[] = [{ ...this.#position }];
        for (let index = 1; index < path.length; index++) {
            const centre = cellToWorld(world, path[index]);
            points.push({ x: centre.x, z: centre.z });
        }
        if (path.length === 1) {
            const centre = cellToWorld(world, path[0]);
            points.push({ x: centre.x, z: centre.z });
        }

        const route = buildRoute(points);
        this.#route = route;
        this.#arrival = request;
        this.#travelled = 0;

        if (route.length < config.movement.arriveEpsilon) {
            this.#cell = { x: request.approach.x, z: request.approach.z };
            this.#completeArrival();
            return true;
        }

        this.events.emit('path-started', {
            path: path.map((cell) => ({ x: cell.x, z: cell.z })),
            target: { ...request.target },
            taskId: request.taskId,
        });
        return true;
    }

    #completeArrival(): void {
        const arrival = this.#arrival;
        this.#route = null;
        this.#arrival = null;
        this.#travelled = 0;
        this.#speed = 0;

        if (arrival) {
            this.#cell = { x: arrival.approach.x, z: arrival.approach.z };
            const dir = directionFromDelta(
                arrival.target.x - this.#cell.x,
                arrival.target.z - this.#cell.z,
            );
            if (dir !== null) this.#setFacing(dir);
        }

        this.events.emit('arrived', {
            cell: { ...this.#cell },
            facing: this.#facing,
            target: arrival ? { ...arrival.target } : null,
            taskId: arrival?.taskId ?? null,
        });
    }

    #cellAtPosition(world: WorldGrid): GridCell {
        const cell = worldToCell(world, this.#position.x, this.#position.z);
        const clamped = {
            x: Math.min(world.size - 1, Math.max(0, cell.x)),
            z: Math.min(world.size - 1, Math.max(0, cell.z)),
        };
        return cellAt(world, clamped.x, clamped.z);
    }

    #setTravelFacing(dir: Dir | null): void {
        if (dir === null) return;
        this.#setFacing(dir);
    }

    #setFacing(dir: Dir): void {
        if (dir === this.#facing) return;
        this.#facing = dir;
        this.#targetYaw = YAW_BY_DIR[dir];
        this.events.emit('facing', { cell: { ...this.#cell }, dir });
    }

    #syncTransform(dt: number): void {
        this.#yaw = dampAngle(this.#yaw, this.#targetYaw, config.movement.turnRate, dt);
        this.object.position.x = this.#position.x;
        this.object.position.y = config.movement.groundOffset;
        this.object.position.z = this.#position.z;
        this.object.rotation.y = this.#yaw;
    }

    #animate(dt: number): void {
        const moving = this.#route !== null && this.#speed > 0.02;
        this.#movingBlend = damp(this.#movingBlend, moving ? 1 : 0, 10, dt);
        const walk = this.#movingBlend;
        const idle = 1 - walk;
        const { bobAmplitude, walkRoll, armSwing, legSwing, idleBob, idleSway } = config.movement;

        this.#rig.visual.position.y =
            walk * Math.abs(Math.sin(this.#walkPhase)) * bobAmplitude +
            idle * Math.sin(this.#idleTime * 1.7) * idleBob;
        this.#rig.visual.rotation.z =
            walk * Math.sin(this.#walkPhase * 0.5) * walkRoll +
            idle * Math.sin(this.#idleTime * 0.9) * idleSway;

        const swing = Math.sin(this.#walkPhase);
        this.#rig.arms.left.rotation.x = walk * swing * armSwing;
        this.#rig.arms.right.rotation.x = -walk * swing * armSwing;
        this.#rig.legs.left.rotation.x = -walk * swing * legSwing;
        this.#rig.legs.right.rotation.x = walk * swing * legSwing;

        // Idle arms breathe a little so the villager never looks frozen.
        const breathe = idle * Math.sin(this.#idleTime * 1.3) * 0.05;
        this.#rig.arms.left.rotation.x += breathe;
        this.#rig.arms.right.rotation.x -= breathe;
    }
}
