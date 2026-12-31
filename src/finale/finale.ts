import {
    Box3,
    Group,
    MathUtils,
    MeshLambertMaterial,
    PointLight,
    Vector3,
    type Object3D,
    type Scene,
} from 'three';
import { config } from '../config';
import { Emitter } from '../input/events';
import type { ProjectCamera } from '../ProjectCamera';
import { getGameState, isCellBlockedByPendingTask } from '../tasks/taskStore';
import { Villager } from '../villager/Villager';
import { getVillager, hasVillager } from '../villager/villagerStore';
import { getWorld } from '../world/worldStore';
import { cellAt, cellToWorld, neighboursOf } from '../world/grid';
import { maskDirs } from '../world/types';
import type { Vec2, WorldGrid } from '../world/types';
import { MARY, JOSEPH, JOSEPH_MODEL, MARY_DONKEY, SIDE_OFFSETS, type CastModel } from './cast';
import { loadAvatarRig } from '../villager/avatarFigure';
import { getBabyModelClone } from './babyPortrait';

export interface FinaleEvents {
    /** Cutscene begins (skip hint may appear). */
    'finale-started': void;
    /** Family arrived, star lit — banner time. Fires once per run or skip. */
    'finale-complete': void;
    /** Reveal ramp 0→1; step 07's sky stars brighten with the guiding star. */
    'star-brightness': number;
}

type FinaleState = 'idle' | 'walking' | 'revealing' | 'done';

/** How long each follower waits before stepping off from the gate. */
const STAGGER_SECONDS = [0, 1.2] as const;
const REVEAL_SECONDS = 5;
/** Focus/zoom drift rate (1/s) — exponential, so the ending eases in. */
const DRIFT_RATE = 0.12;
/** Faster follow while the family is walking, so they stay in frame. */
const FAMILY_FOLLOW_RATE = 1.2;
const ZOOM_STEP = 0.32;
/** Ease the donkey pair into its side-by-side spot once they reach the last tile. */
const SIDE_OFFSET_RATE = 3.5;
/** Lateral targets in cast order; applied on arrival, never during the walk. */
const FINAL_OFFSETS = [SIDE_OFFSETS.joseph, SIDE_OFFSETS.maryDonkey] as const;

const STAR_INTENSITY = 2.2;
const GLOW = { color: '#ffb45e' };

/** The baby-jesus.glb manger rests on the stable's straw bed (floor top 0.06). */
const MANGER_LOCAL = new Vector3(0, 0.062, 0.05);
/** Baby model's visual size once placed in the manger. */
const MANGER_BABY_SIZE = 0.28;

function yawForDir(dir: number): number {
    return (((2 - dir) % 4) * Math.PI) / 2;
}

interface Walker {
    villager: Villager;
    nextCell: number;
    startDelay: number;
    /** Lateral spot to ease into on the last tile (0 for Joseph). */
    finalOffset: number;
    started: boolean;
    finished: boolean;
    unsubscribe: () => void;
}

/**
 * Step 05 cutscene: after `all-tasks-complete`, Joseph walks beside Mary on
 * the donkey down the cleared road from the gate to the manger so the child
 * can be born.
 * Their arrival pulses warm light, brightens the star and drifts the camera in;
 * the finale card (with the swaddled baby) is the HUD's job. Skippable with
 * Space/Enter/Escape; re-runs on refresh (no persistence).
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
    #glow: PointLight;
    #stableStarMaterial: MeshLambertMaterial | null = null;
    #baby: Object3D | null = null;
    #babyLoaded = false;
    #babyShown = false;
    #preFocus = new Vector3();
    #preZoom = 1;
    #normalSpeed = config.movement.speed;
    #joseph: Villager;
    #mary: Villager;
    #castKicked = false;

    constructor(scene: Scene, camera: ProjectCamera) {
        this.#camera = camera;

        this.#group.name = 'finale-cast';
        this.#group.visible = false;

        // Procedural placeholders until the GLBs land (also the fallback if a
        // load fails); the swaps happen in preloadCast.
        const joseph = new Villager(JOSEPH);
        this.#joseph = joseph;
        joseph.object.name = 'joseph';
        const mary = new Villager(MARY);
        this.#mary = mary;
        mary.object.name = 'mary-donkey';
        this.#walkers = [joseph, mary].map((villager, index) => ({
            villager,
            nextCell: 0,
            startDelay: STAGGER_SECONDS[index] ?? 0,
            finalOffset: FINAL_OFFSETS[index] ?? 0,
            started: false,
            finished: false,
            unsubscribe: () => {},
        }));

        // Arrival prop: warm glow that illuminates the stable's star at the finale.
        this.#glow = new PointLight(GLOW.color, 0, 7, 2);

        this.#group.add(joseph.object, mary.object, this.#glow);
        scene.add(this.#group);
    }

    /**
     * Fetch + build the modelled finale cast (Mary-on-donkey and Joseph). Named
     * limb pairs become the swing pivots; each model is measured and scaled to
     * its fitHeight. Large files, so main.ts calls this early (start overlay /
     * last tasks), never at boot.
     */
    preloadCast(): void {
        if (this.#castKicked) return;
        this.#castKicked = true;
        function load(label: string, model: CastModel, villager: Villager): void {
            void loadAvatarRig(model.url, {
                fitHeight: model.fitHeight,
                armSwingScale: model.armSwingScale,
                lantern: model.lantern,
            })
                .then((rig) => villager.setRig(rig))
                .catch((error) => {
                    console.warn(`${label} glb failed to load, keeping the placeholder`, error);
                });
        }
        load('mary-donkey', MARY_DONKEY, this.#mary);
        load('joseph', JOSEPH_MODEL, this.#joseph);
    }

    /** Dev GUI hook: apply the glow target immediately once the reveal has settled. */
    applyMangerGlowIntensity(): void {
        if (this.#state === 'done') {
            this.#glow.intensity = config.finale.mangerGlow.intensity;
        }
    }

    /** Preload the baby model so it can appear in the manger on arrival. */
    preloadBabyModel(): void {
        if (this.#babyLoaded) return;
        this.#babyLoaded = true;
        void getBabyModelClone()
            .then((model) => {
                this.#baby = model;
                this.#baby.visible = this.#babyShown;
                this.#baby.name = 'manger-baby';
                // If we already reached revealing/done, place it now.
                if (this.#state === 'revealing' || this.#state === 'done') {
                    this.#placeBabyInManger(getWorld());
                    this.#group.add(this.#baby);
                    this.#baby.visible = true;
                    this.#babyShown = true;
                }
            })
            .catch((error) => {
                console.warn('baby model failed to load for manger', error);
            });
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
        // The trunk already ends on a walkable cell beside the stable (the
        // stable tile itself is a building). Drop the gate cell we spawn on:
        // moveTo no longer emits `arrived` for a same-cell no-op, so starting
        // there would stall the chain. Every remaining cell is walkable.
        const cells = world.trunk.filter((cell) => cellAt(world, cell.x, cell.z).walkable);
        const gateIndex = cells.findIndex(
            (cell) => cell.x === world.gate.x && cell.z === world.gate.z,
        );
        this.#walkCells = cells.slice(gateIndex === 0 ? 1 : 0);
        if (this.#walkCells.length === 0) this.#walkCells = [...cells];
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
            walker.villager.rig.visual.position.x = 0;
            walker.nextCell = 0;
            walker.started = false;
            walker.finished = false;
            walker.unsubscribe = walker.villager.events.on('arrived', () =>
                this.#onArrived(walker),
            );
        }

        this.#stepPlayerAside();

        this.#babyShown = false;
        if (this.#baby) this.#baby.visible = false;
        this.preloadBabyModel();
        this.preloadCast();

        this.#elapsed = 0;
        this.#revealAge = 0;
        this.#state = 'walking';
        this.events.emit('star-brightness', 0);
        this.events.emit('finale-started', undefined);
    }

    /** Jump straight to the end state (Space/Enter/Escape during the cutscene). */
    skip(): void {
        if (this.#state !== 'walking' && this.#state !== 'revealing') return;
        const world = getWorld();
        const lastWalkable = this.#walkCells[this.#walkCells.length - 1] ?? world.gate;
        for (const walker of this.#walkers) {
            walker.villager.spawn(lastWalkable);
            walker.villager.faceToward(world.stable, true);
            walker.villager.rig.visual.position.x = walker.finalOffset;
        }
        this.#showBabyInManger();
        this.#finish();
    }

    /** Undo everything (world reroll): back to idle, camera restored. */
    reset(): void {
        for (const walker of this.#walkers) walker.unsubscribe();
        this.#group.visible = false;
        if (this.#stableStarMaterial) this.#stableStarMaterial.emissiveIntensity = 0;
        this.#stableStarMaterial = null;
        this.#glow.intensity = 0;
        this.events.emit('star-brightness', 0);
        if (this.#baby) this.#baby.visible = false;
        this.#babyShown = false;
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
            const visual = walker.villager.rig.visual;
            visual.position.x = MathUtils.damp(
                visual.position.x,
                walker.finished ? walker.finalOffset : 0,
                SIDE_OFFSET_RATE,
                dt,
            );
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
            // The incoming road can turn just before the stable, so travel
            // direction isn't necessarily the manger direction — face it.
            walker.villager.faceToward(getWorld().stable);
            if (walker.villager.object.name === 'joseph' && this.#state === 'walking') {
                this.#state = 'revealing';
                this.#revealAge = 0;
                this.#showBabyInManger();
            }
            return;
        }
        walker.villager.moveTo(this.#walkCells[walker.nextCell]);
    }

    /**
     * The family all converge on the last walk cell (with side offsets). If
     * the player is standing there — or on the cell the procession comes from
     * — walk them to a nearby clear tile so they don't overlap Joseph.
     * Direct moveTo: cutscene choreography must not touch the score.
     */
    #stepPlayerAside(): void {
        if (!hasVillager()) return;
        const player = getVillager();
        const landing = this.#walkCells[this.#walkCells.length - 1];
        const approach = this.#walkCells[this.#walkCells.length - 2];
        if (!landing) return;

        const onLanding = player.cell.x === landing.x && player.cell.z === landing.z;
        const onApproach =
            approach !== undefined && player.cell.x === approach.x && player.cell.z === approach.z;
        if (!onLanding && !onApproach) return;

        const world = getWorld();
        const pathKeys = new Set(this.#walkCells.map((cell) => `${cell.x},${cell.z}`));
        const isFree = (x: number, z: number): boolean => {
            const cell = cellAt(world, x, z);
            return (
                cell.walkable &&
                !cell.building &&
                !isCellBlockedByPendingTask(x, z) &&
                !pathKeys.has(`${x},${z}`)
            );
        };

        // Prefer a neighbour of the landing cell (a short step that reads as
        // "stepping aside"), then fall back to anything within 2 tiles.
        const beside = neighboursOf(world, cellAt(world, landing.x, landing.z))
            .filter(({ cell }) => isFree(cell.x, cell.z))
            .map(({ cell }) => ({ x: cell.x, z: cell.z }));
        let spot = beside[0];

        if (!spot) {
            const candidates: Array<{ x: number; z: number; distance: number }> = [];
            for (let dz = -2; dz <= 2; dz++) {
                for (let dx = -2; dx <= 2; dx++) {
                    const x = landing.x + dx;
                    const z = landing.z + dz;
                    if (x < 0 || z < 0 || x >= world.size || z >= world.size) continue;
                    if (!isFree(x, z)) continue;
                    candidates.push({
                        x,
                        z,
                        distance: Math.abs(dx) + Math.abs(dz),
                    });
                }
            }
            candidates.sort((a, b) => a.distance - b.distance || a.z - b.z || a.x - b.x);
            spot = candidates[0];
        }

        if (spot) player.moveTo(spot);
    }

    #placeRevealProps(world: WorldGrid): void {
        const centre = cellToWorld(world, world.stable);
        this.#glow.position.set(centre.x, 0.6, centre.z);
        this.#stableStarMaterial = this.#findStableStarMaterial();
        // Start dim so the reveal can brighten it.
        if (this.#stableStarMaterial) this.#stableStarMaterial.emissiveIntensity = 0;
    }

    #findStableStarMaterial(): MeshLambertMaterial | null {
        // The stable star is a named mesh added by renderWorld to the stable tile.
        // Search the scene graph via the world root's parent (scene) by walking up
        // from this group (this group is in the scene).
        let root: Object3D | null = this.#group;
        while (root.parent) root = root.parent;
        let found: MeshLambertMaterial | null = null;
        root.traverse((obj) => {
            if (found) return;
            if (obj.name !== 'stable-star') return;
            const mesh = obj as unknown as { material?: unknown };
            const mat = mesh.material;
            if (mat && (mat as MeshLambertMaterial).isMeshLambertMaterial) {
                found = mat as MeshLambertMaterial;
            }
        });
        return found;
    }

    #placeBabyInManger(world: WorldGrid): void {
        if (!this.#baby) return;
        const centre = cellToWorld(world, world.stable);
        const stableCell = cellAt(world, world.stable.x, world.stable.z);
        const dir = maskDirs(stableCell.roads)[0] ?? 2;
        const yaw = yawForDir(dir);

        // Reset transform before measuring.
        this.#baby.position.set(0, 0, 0);
        this.#baby.rotation.set(0, 0, 0);
        this.#baby.scale.setScalar(1);
        this.#baby.updateMatrixWorld(true);

        const box = new Box3().setFromObject(this.#baby);
        const size = box.getSize(new Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = MANGER_BABY_SIZE / maxDim;
        this.#baby.scale.setScalar(scale);

        // Face the stable's opening direction, then lay gently in the crib.
        this.#baby.rotation.set(-Math.PI * 0.08, yaw, 0);
        this.#baby.updateMatrixWorld(true);

        const scaledBox = new Box3().setFromObject(this.#baby);
        const scaledCentre = scaledBox.getCenter(new Vector3());

        // Place the model sitting in the manger, centered over the straw bed.
        const localTarget = MANGER_LOCAL.clone();
        localTarget.applyAxisAngle(new Vector3(0, 1, 0), yaw);
        const worldTarget = new Vector3(centre.x, 0, centre.z).add(localTarget);

        this.#baby.position.copy(worldTarget.sub(scaledCentre));
        this.#baby.updateMatrixWorld(true);
        const placedBox = new Box3().setFromObject(this.#baby);
        const lift = worldTarget.y - placedBox.min.y;
        this.#baby.position.y += lift;
    }

    #showBabyInManger(): void {
        if (this.#babyShown) return;
        if (!this.#baby) {
            // Not loaded yet; will be placed when load resolves.
            this.#babyShown = true;
            this.preloadBabyModel();
            return;
        }
        this.#placeBabyInManger(getWorld());
        if (!this.#baby.parent) this.#group.add(this.#baby);
        this.#baby.visible = true;
        this.#babyShown = true;
    }

    #driftCamera(dt: number): void {
        // Follow the family while they walk (they may start far from wherever
        // the player had centred the camera), then settle on the manger.
        const target = new Vector3();
        let active = 0;
        for (const walker of this.#walkers) {
            if (walker.finished) continue;
            target.add(walker.villager.object.position);
            active++;
        }
        if (active > 0) target.multiplyScalar(1 / active);
        else target.copy(this.#stableCentre);
        target.y = 0;

        const rate = this.#state === 'walking' ? FAMILY_FOLLOW_RATE : DRIFT_RATE;
        if (this.#state === 'revealing') target.copy(this.#stableCentre);

        const focus = this.#camera.getFocus();
        focus.lerp(target, 1 - Math.exp(-rate * dt));
        this.#camera.setFocus(focus);
        this.#camera.setZoom(
            MathUtils.damp(this.#camera.zoom, this.#preZoom + ZOOM_STEP, DRIFT_RATE, dt),
        );
    }

    #animateReveal(): void {
        const t = MathUtils.smoothstep(Math.min(1, this.#revealAge / 2), 0, 1);
        // Warm glow ramps and the stable's real star brightens as the family arrives.
        if (this.#stableStarMaterial) this.#stableStarMaterial.emissiveIntensity = STAR_INTENSITY * t;
        this.events.emit('star-brightness', t);
        this.#glow.intensity = config.finale.mangerGlow.intensity * t;
    }

    #finish(): void {
        for (const walker of this.#walkers) {
            walker.unsubscribe();
            walker.finished = true;
        }
        if (this.#stableStarMaterial) this.#stableStarMaterial.emissiveIntensity = STAR_INTENSITY;
        this.#glow.intensity = config.finale.mangerGlow.intensity;
        this.events.emit('star-brightness', 1);
        config.movement.speed = this.#normalSpeed;
        this.#state = 'done';
        this.events.emit('finale-complete', undefined);
    }
}
