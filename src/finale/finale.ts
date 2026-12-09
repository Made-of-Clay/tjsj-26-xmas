import {
    Group,
    MathUtils,
    Mesh,
    MeshLambertMaterial,
    OctahedronGeometry,
    PointLight,
    Vector3,
    type Scene,
} from 'three';
import { config } from '../config';
import { Emitter } from '../input/events';
import type { ProjectCamera } from '../ProjectCamera';
import { getGameState } from '../tasks/taskStore';
import { Villager } from '../villager/Villager';
import { getWorld } from '../world/worldStore';
import { cellAt, cellToWorld } from '../world/grid';
import { maskDirs, type Vec2, type WorldGrid } from '../world/types';
import { createBaby, createDonkeyRig, MARY, JOSEPH, SIDE_OFFSETS } from './cast';

export interface FinaleEvents {
    /** Cutscene begins (skip hint may appear). */
    'finale-started': void;
    /** Baby revealed, star lit — banner time. Fires once per run or skip. */
    'finale-complete': void;
}

type FinaleState = 'idle' | 'walking' | 'revealing' | 'done';

/** How long each follower waits before stepping off from the gate. */
const STAGGER_SECONDS = [0, 1.2, 2.4] as const;
const REVEAL_SECONDS = 5;
/** Focus/zoom drift rate (1/s) — exponential, so the ending eases in. */
const DRIFT_RATE = 0.12;
const ZOOM_STEP = 0.32;

const STAR = { color: '#ffe0a0', intensity: 1.8 };
const GLOW = { color: '#ffb45e', peak: 3.2, settle: 1.6 };
const UP = new Vector3(0, 1, 0);

interface Walker {
    villager: Villager;
    nextCell: number;
    startDelay: number;
    started: boolean;
    finished: boolean;
    unsubscribe: () => void;
}

/** Maps local +Z onto a direction — mirrors tileGeometry's yawForDir. */
function yawForDir(dir: number): number {
    return (((2 - dir) % 4) * Math.PI) / 2;
}

/**
 * Step 05 cutscene: after `all-tasks-complete`, Mary, Joseph and the donkey
 * walk the cleared road from the gate to the manger; Joseph's arrival reveals
 * the baby, pulses warm light, brightens the star, drifts the camera in and
 * shows the finale banner. Skippable with Space/Enter/Escape; re-runs on
 * refresh (no persistence).
 */
export class Finale {
    readonly events = new Emitter<FinaleEvents>();
    #camera: ProjectCamera;
    #group = new Group();
    #walkers: Walker[] = [];
    #walkCells: Vec2[] = [];
    #stableCentre = new Vector3();
    #state: FinaleState = 'idle';
    #elapsed = 0;
    #revealAge = 0;
    #baby: Group;
    #star: Mesh;
    #starMaterial: MeshLambertMaterial;
    #glow: PointLight;
    #preFocus = new Vector3();
    #preZoom = 1;
    #normalSpeed = config.movement.speed;

    constructor(scene: Scene, camera: ProjectCamera) {
        this.#camera = camera;

        this.#group.name = 'finale-cast';
        this.#group.visible = false;

        const joseph = new Villager(JOSEPH);
        joseph.object.name = 'joseph';
        const mary = new Villager(MARY);
        mary.object.name = 'mary';
        const donkey = new Villager(JOSEPH, createDonkeyRig());
        donkey.object.name = 'donkey';
        this.#walkers = [joseph, mary, donkey].map((villager, index) => ({
            villager,
            nextCell: 0,
            startDelay: STAGGER_SECONDS[index] ?? 0,
            started: false,
            finished: false,
            unsubscribe: () => {},
        }));
        mary.rig.visual.position.x = SIDE_OFFSETS.mary;
        donkey.rig.visual.position.x = SIDE_OFFSETS.donkey;

        // Reveal props (hidden until arrival): baby in the manger, star overlay, warm glow.
        this.#baby = createBaby();
        this.#starMaterial = new MeshLambertMaterial({
            color: STAR.color,
            emissive: STAR.color,
            emissiveIntensity: 0,
            transparent: true,
            opacity: 0,
        });
        this.#star = new Mesh(new OctahedronGeometry(0.095, 0), this.#starMaterial);
        this.#glow = new PointLight(GLOW.color, 0, 7, 2);

        this.#group.add(
            joseph.object,
            mary.object,
            donkey.object,
            this.#baby,
            this.#star,
            this.#glow,
        );
        scene.add(this.#group);
    }

    get state(): FinaleState {
        return this.#state;
    }

    /**
     * Begin the cutscene. No-op unless every task is complete and state is
     * idle; `force` skips the task check (dev GUI only).
     */
    start(force = false): void {
        if (this.#state !== 'idle') return;
        if (!force && getGameState() !== 'complete') return;

        const world = getWorld();
        const cells = world.trunk.filter((cell) => cellAt(world, cell.x, cell.z).walkable);
        this.#walkCells = [...cells, world.stable]; // last hop approaches the manger
        const centre = cellToWorld(world, world.stable);
        this.#stableCentre.set(centre.x, centre.y, centre.z);
        this.#placeRevealProps(world);

        this.#preFocus.copy(this.#camera.getFocus());
        this.#preZoom = this.#camera.zoom;

        // Quiet pace for the walk; restored on completion, skip and reset.
        config.movement.speed = config.finale.walkSpeed;

        this.#group.visible = true;
        for (const walker of this.#walkers) {
            walker.villager.spawn(world.gate, world.gateDir);
            walker.nextCell = 0;
            walker.started = false;
            walker.finished = false;
            walker.unsubscribe = walker.villager.events.on('arrived', () =>
                this.#onArrived(walker),
            );
        }

        this.#elapsed = 0;
        this.#revealAge = 0;
        this.#state = 'walking';
        this.events.emit('finale-started', undefined);
    }

    /** Jump straight to the end state (Space/Enter/Escape during the cutscene). */
    skip(): void {
        if (this.#state !== 'walking' && this.#state !== 'revealing') return;
        const world = getWorld();
        const lastWalkable = this.#walkCells[this.#walkCells.length - 2] ?? world.gate;
        for (const walker of this.#walkers) walker.villager.spawn(lastWalkable);
        this.#finish();
    }

    /** Undo everything (world reroll): back to idle, camera restored. */
    reset(): void {
        for (const walker of this.#walkers) walker.unsubscribe();
        this.#group.visible = false;
        this.#baby.visible = false;
        this.#baby.scale.setScalar(1);
        this.#starMaterial.emissiveIntensity = 0;
        this.#starMaterial.opacity = 0;
        this.#glow.intensity = 0;
        if (this.#state !== 'idle') {
            this.#camera.setFocus(this.#preFocus);
            this.#camera.setZoom(this.#preZoom);
            config.movement.speed = this.#normalSpeed;
        }
        this.#state = 'idle';
        this.#walkCells = [];
    }

    update(dt: number): void {
        if (this.#state === 'idle' || this.#state === 'done') return;

        this.#elapsed += dt;
        for (const walker of this.#walkers) {
            if (!walker.started && !walker.finished && this.#elapsed >= walker.startDelay) {
                walker.started = true;
                walker.villager.moveTo(this.#walkCells[0]);
            }
            walker.villager.update(dt);
        }

        this.#driftCamera(dt);

        if (this.#state === 'revealing') {
            this.#revealAge += dt;
            this.#animateReveal();
            if (this.#revealAge >= REVEAL_SECONDS) this.#finish();
        }
    }

    #onArrived(walker: Walker): void {
        walker.nextCell++;
        if (walker.nextCell >= this.#walkCells.length) {
            walker.finished = true;
            walker.unsubscribe();
            if (walker.villager.object.name === 'joseph' && this.#state === 'walking') {
                this.#state = 'revealing';
                this.#revealAge = 0;
                this.#baby.visible = true;
                this.#baby.scale.setScalar(0.01);
            }
            return;
        }
        walker.villager.moveTo(this.#walkCells[walker.nextCell]);
    }

    #placeRevealProps(world: WorldGrid): void {
        const stableCell = cellAt(world, world.stable.x, world.stable.z);
        const yaw = yawForDir(maskDirs(stableCell.roads)[0] ?? 2);
        const centre = cellToWorld(world, world.stable);

        this.#star.position.set(centre.x, 0.99, centre.z);

        const cribLocal = new Vector3(0, 0.135, 0.05).applyAxisAngle(UP, yaw);
        this.#baby.position.set(centre.x + cribLocal.x, cribLocal.y, centre.z + cribLocal.z);
        this.#baby.rotation.y = yaw;

        this.#glow.position.set(centre.x, 0.6, centre.z);
    }

    #driftCamera(dt: number): void {
        const focus = this.#camera.getFocus();
        focus.lerp(this.#stableCentre, 1 - Math.exp(-DRIFT_RATE * dt));
        this.#camera.setFocus(focus);
        this.#camera.setZoom(
            MathUtils.damp(this.#camera.zoom, this.#preZoom + ZOOM_STEP, DRIFT_RATE, dt),
        );
    }

    #animateReveal(): void {
        const t = MathUtils.smoothstep(Math.min(1, this.#revealAge / 2), 0, 1);
        // Baby scales in; star and warm glow ramp with a soft ease.
        this.#baby.scale.setScalar(t);
        this.#starMaterial.emissiveIntensity = STAR.intensity * t;
        this.#starMaterial.opacity = t;

        const pulse =
            this.#revealAge < 2
                ? GLOW.peak * t
                : GLOW.settle + Math.sin((this.#revealAge - 2) * 1.4) * 0.25;
        this.#glow.intensity = pulse;
    }

    #finish(): void {
        for (const walker of this.#walkers) {
            walker.unsubscribe();
            walker.finished = true;
        }
        this.#baby.scale.setScalar(1);
        this.#starMaterial.emissiveIntensity = STAR.intensity;
        this.#starMaterial.opacity = 1;
        this.#glow.intensity = GLOW.settle;
        config.movement.speed = this.#normalSpeed;
        this.#state = 'done';
        this.events.emit('finale-complete', undefined);
    }
}
