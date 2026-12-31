import { Box3, Color, Group, PCFShadowMap, Timer, Vector3 } from 'three';
import type { Object3D } from 'three';
import { WebGPURenderer } from 'three/webgpu';
import Stats from 'stats.js';
import './style.css';
import { addLights } from './addLights';
import { addHelpers } from './addHelpers';
import {
    playClick,
    playLampChime,
    playFireWoosh,
    playSnowClear,
    playBrambleClear,
    unlockAudio,
    isMuted,
    setMuted,
} from './audio/sfx';
import { startAmbientMusic, syncAmbientMusic } from './audio/music';
import { isCompactDevice } from './helpers/responsiveness';
import { config } from './config';
import { getScene } from './getScene';
import { ProjectCamera } from './ProjectCamera';
import { setWorldInput } from './input/inputStore';
import { WorldInput } from './input/WorldInput';
import { Villager } from './villager/Villager';
import { loadAvatarRig } from './villager/avatarFigure';
import { addVillagerDevGui } from './villager/devGui';
import { setVillager } from './villager/villagerStore';
import { createHud } from './hud/hud';
import { copy } from './hud/copy';
import { createTutorial } from './hud/tutorial';
import { Finale } from './finale/finale';
import {
    ensureBabyPortraitReady,
    preloadBabyPortraitModel,
    type BabyPortrait,
} from './finale/babyPortrait';
import { addFinaleDevGui } from './finale/devGui';
import {
    completeTask,
    getTask,
    getTasks,
    getTaskCounts,
    setTasks,
    taskEvents,
} from './tasks/taskStore';
import { scatterTasks } from './tasks/scatterTasks';
import { createTaskObjects, type TaskObject } from './tasks/taskMeshes';
import {
    getGlowEmitters,
    lightLamp,
    resetEffects,
    spawnBurst,
    updateEffects,
} from './tasks/effects';
import { createGlowMotes } from './vfx/glowMotes';
import { createNightSky } from './vfx/nightSky';
import { createSnowfall } from './vfx/snowfall';
import { createPostprocessing } from './vfx/postprocessing';
import { addPerformanceGui } from './vfx/devGui';
import { addWorldDevGui } from './world/devGui';
import { generateWorld } from './world/generateWorld';
import { disposeWorldGroup, renderWorld } from './world/renderWorld';
import { setWorld, getWorld } from './world/worldStore';
import { cellToWorld } from './world/grid';
import type { Vec2 } from './world/types';
import { getStandSpots, isStandSpot } from './game/interaction';
import {
    addMoves,
    computeGreedyTourPar,
    getScoreSummary,
    recordCompletion,
    refundMoves,
    resetScore,
} from './game/scoreStore';

const modelPreviewMode = new URLSearchParams(location.search).has('models');
if (modelPreviewMode) {
    document.getElementById('start-overlay')?.classList.add('hidden');
    const { runModelPreview } = await import('./modelPreview');
    await runModelPreview();
    // Model preview owns the page; keep module from running game init.
    await new Promise<void>(() => {});
}

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const compact = isCompactDevice();
// Default to the WebGL2 backend: stable on NVIDIA proprietary/Vulkan stacks where
// WebGPU (Dawn/Vulkan) can hit VK_ERROR_OUT_OF_DEVICE_MEMORY/device-lost (e.g. T600).
// Opt into native WebGPU with ?webgpu.
const useWebGPU = new URLSearchParams(location.search).has('webgpu');
const debugMode = new URLSearchParams(location.search).has('debug');
if (!debugMode) {
    config.seed = Math.floor(Math.random() * 1_000_000_000);
}
const renderer = new WebGPURenderer({
    canvas,
    antialias: !useWebGPU,
    alpha: true,
    forceWebGL: !useWebGPU,
});
// TSL/Node materials need the renderer's backend ready before the first frame.
await renderer.init();
// Composer passes render in sequence; reset once per frame for an honest audit.
renderer.info.autoReset = false;
renderer.setPixelRatio(
    Math.min(
        window.devicePixelRatio,
        compact ? config.performance.compactPixelRatio : config.performance.maxPixelRatio,
    ),
);
if (useWebGPU) {
    // Surface WebGPU device loss clearly (OOM/driver reset) instead of failing silently.
    const device = (renderer.backend as unknown as { device?: { lost: Promise<unknown> } }).device;
    device?.lost.then((info) => {
        console.error('[renderer] WebGPU device lost', info);
    });
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
const scene = getScene();
scene.background = new Color(config.visual.background);

const lights = addLights();

const camera = new ProjectCamera(canvas);
scene.add(camera.instance);

// ===== ✨ STEP 07: NIGHT SKY, SNOW, TORCH MOTES =====
const sky = createNightSky(scene);
const snow = createSnowfall(scene, compact ? config.vfx.snow.compactCount : config.vfx.snow.count);
const motes = createGlowMotes(scene, getGlowEmitters);

addHelpers();

const input = new WorldInput(canvas, camera, scene);
setWorldInput(input);

// ===== 🧑‍🌾 VILLAGER =====
const villager = new Villager();
setVillager(villager);
scene.add(villager.object);
// Swap the placeholder figure for the modelled avatar once it has loaded.
loadAvatarRig()
    .then((rig) => villager.setRig(rig))
    .catch((error) => console.warn('avatar failed to load, keeping the placeholder', error));

// ===== 📋 TASKS (step 04) =====
const hud = createHud();
hud.onNewGame(() => newRandomTown());

let panHintDismissed = false;
function maybeShowPanHint(): void {
    if (!compact && !panHintDismissed) hud.showPanHint();
}
function dismissPanHint(): void {
    if (panHintDismissed) return;
    panHintDismissed = true;
    hud.hidePanHint();
}
maybeShowPanHint();

// ===== 🌟 FINALE (step 05) =====
const finale = new Finale(scene, camera);
finale.events.on('finale-started', () => {
    dismissPanHint();
    hud.showSkipHint();
});
finale.events.on('star-brightness', (value) => sky.setStarBrightness(value));

// The ending card shows the swaddled baby. Its tiny renderer is built lazily on
// the first ending, so nothing is allocated (or drawn) until the finale plays.
let babyPortrait: BabyPortrait | null = null;
let showBabyPortrait = false;
let scoreRecorded = false;

function updateHud(): void {
    hud.update(getTaskCounts(), getScoreSummary());
}

function refreshSelectionHighlight(): void {
    if (!selectedTaskId) {
        input.highlight.setSelection(null, []);
        return;
    }
    const task = getTask(selectedTaskId);
    if (!task || task.state === 'done') {
        selectedTaskId = null;
        input.highlight.setSelection(null, []);
        return;
    }
    const world = getWorld();
    input.highlight.setSelection(
        cellToWorld(world, task.cell),
        getStandSpots(task).map((spot) => cellToWorld(world, spot)),
    );
}

function clearSelection(): void {
    selectedTaskId = null;
    refreshSelectionHighlight();
}

function selectTask(taskId: string): void {
    const task = getTask(taskId);
    if (!task || task.state === 'done') {
        clearSelection();
        return;
    }
    selectedTaskId = taskId;
    refreshSelectionHighlight();
}

function tryInteractWithTask(taskId: string): boolean {
    const task = getTask(taskId);
    if (!task || task.state === 'done') return false;
    if (!isStandSpot(task, villager.cell)) return false;
    completeTask(taskId);
    // After interacting, deselect (it will also clear on task completion).
    if (selectedTaskId === taskId) clearSelection();
    return true;
}

function handleTaskClick(taskId: string): void {
    const task = getTask(taskId);
    if (!task || task.state === 'done') {
        clearSelection();
        return;
    }

    // Standing in a valid stand tile: interact immediately (no selection required).
    if (tryInteractWithTask(taskId)) {
        playClick();
        return;
    }

    // Clicked the already-selected object: deselect.
    if (selectedTaskId === taskId) {
        playClick();
        clearSelection();
        return;
    }

    // Otherwise select and show valid stand tiles (no movement).
    playClick();
    if (task.kind === 'snow' || task.kind === 'lamp') {
        hud.flashCounter(task.kind);
    }
    selectTask(taskId);
}

function isSameCell(a: Vec2, b: Vec2): boolean {
    return a.x === b.x && a.z === b.z;
}

function handleTileClick(cell: { x: number; z: number }): void {
    const target = { x: cell.x, z: cell.z };
    // Clicking current tile doesn't count/move.
    if (isSameCell(villager.cell, target)) return;

    // Move command (keeps selection). Blocked/unreachable => ignored (no count).
    const result = villager.moveTo(target);
    if (!result.started) return;

    addMoves(result.steps);
    hud.flashCounter('moves', result.steps);
    playClick();
    updateHud();
}

function randomSeed(): number {
    return Math.floor(Math.random() * 1_000_000_000);
}

let followPlayer = true;
let gameStarted = false;

function projectPoint(worldPos: Vector3): { x: number; y: number; z: number } | null {
    // Tutorial can query before a render tick; make sure matrices are current.
    camera.instance.updateWorldMatrix(true, false);
    camera.instance.updateMatrixWorld();
    const projected = worldPos.clone();
    // project() needs matrixWorldInverse; compute it explicitly for safety.
    (camera.instance as any).matrixWorldInverse.copy(camera.instance.matrixWorld).invert();
    projected
        .applyMatrix4((camera.instance as any).matrixWorldInverse)
        .applyMatrix4(camera.instance.projectionMatrix);
    // Behind camera or wildly off-screen => no usable spotlight.
    if (projected.z < -1 || projected.z > 1) return null;
    const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-projected.y * 0.5 + 0.5) * window.innerHeight;
    return { x, y, z: projected.z };
}

function projectObjectToScreenRect(object: Object3D, padding = 18, minSize = 56): DOMRect | null {
    // Ensure world matrices are current for bounds measurement.
    object.updateWorldMatrix(true, true);
    const box = new Box3().setFromObject(object);
    if (box.isEmpty()) return null;

    const { min, max } = box;
    const corners = [
        new Vector3(min.x, min.y, min.z),
        new Vector3(min.x, min.y, max.z),
        new Vector3(min.x, max.y, min.z),
        new Vector3(min.x, max.y, max.z),
        new Vector3(max.x, min.y, min.z),
        new Vector3(max.x, min.y, max.z),
        new Vector3(max.x, max.y, min.z),
        new Vector3(max.x, max.y, max.z),
    ];

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let visible = 0;
    for (const corner of corners) {
        const p = projectPoint(corner);
        if (!p) continue;
        visible++;
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
    }
    if (visible === 0) return null;

    // Add padding and enforce a minimum spotlight size.
    minX -= padding;
    minY -= padding;
    maxX += padding;
    maxY += padding;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const width = Math.max(minSize, maxX - minX);
    const height = Math.max(minSize, maxY - minY);
    minX = cx - width / 2;
    maxX = cx + width / 2;
    minY = cy - height / 2;
    maxY = cy + height / 2;

    // Reject if completely off-screen.
    if (
        maxX < -100 ||
        minX > window.innerWidth + 100 ||
        maxY < -100 ||
        minY > window.innerHeight + 100
    ) {
        return null;
    }
    return new DOMRect(minX, minY, maxX - minX, maxY - minY);
}

function focusWorldTask(kind: 'snow' | 'lamp' | 'bramble'): DOMRect | null {
    const candidates = getTasks().filter((t) => t.kind === kind);
    if (candidates.length === 0) return null;
    // Prefer a pending task closest to the villager so it's likely on/near screen.
    const origin = villager.cell;
    const sorted = [...candidates].sort((a, b) => {
        if (a.state !== b.state) return a.state === 'pending' ? -1 : 1;
        const da = Math.abs(a.cell.x - origin.x) + Math.abs(a.cell.z - origin.z);
        const db = Math.abs(b.cell.x - origin.x) + Math.abs(b.cell.z - origin.z);
        return da - db;
    });
    for (const task of sorted) {
        const obj = taskObjects.get(task.id);
        if (!obj) continue;
        // Frame the full object (torch body+head / whole pile) instead of a single point.
        const rect = projectObjectToScreenRect(obj.root, 18, kind === 'lamp' ? 72 : 64);
        if (rect) return rect;
    }
    // If none project on-screen (unlikely), frame the nearest anyway.
    const task = sorted[0];
    const obj = taskObjects.get(task.id);
    if (!obj) return null;
    return projectObjectToScreenRect(obj.root, 18, kind === 'lamp' ? 72 : 64);
}

function tutorialFocusTarget(index: number): HTMLElement | DOMRect | null {
    // Spotlight actual in-world objects so each concept is tied to a visible thing.
    // 0: objective -> a snow pile
    // 1: torches -> a torch
    // 2: sticks/points -> sticks (brambles)
    // 3: how-to -> the player character
    if (index === 0) {
        return (
            focusWorldTask('snow') ??
            document.querySelector<HTMLElement>('#hud .hud-counter:nth-child(1)')
        );
    }
    if (index === 1) {
        return (
            focusWorldTask('lamp') ??
            document.querySelector<HTMLElement>('#hud .hud-counter:nth-child(2)')
        );
    }
    if (index === 2) {
        return (
            focusWorldTask('bramble') ??
            document.querySelector<HTMLElement>('#hud .hud-counter:nth-child(3)')
        );
    }
    // Step 4 (index 3): focus the whole player character (head-to-feet), not just the head.
    return (
        projectObjectToScreenRect(villager.object, 22, 84) ??
        document.querySelector<HTMLElement>('#hud .hud-counters')
    );
}

const tutorial = createTutorial({
    resolveFocus: tutorialFocusTarget,
    onOpen: () => lights.setMoonIntensity(1),
    onClose: () => lights.setMoonIntensity(config.lighting.moonIntensity),
});

function focusOnVillager(): void {
    camera.setFocus(new Vector3(villager.object.position.x, 0, villager.object.position.z));
}

function createHudButton(label: string, className: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('pointerdown', (event) => event.stopPropagation());
    button.addEventListener('click', (event) => {
        event.stopPropagation();
        onClick();
    });
    document.body.appendChild(button);
    return button;
}

function syncFollowButton(): void {
    followButton.textContent = followPlayer ? copy.followOnLabel : copy.followOffLabel;
    followButton.title = followPlayer
        ? 'Camera follows player (click to disable)'
        : 'Camera free (click to follow player)';
    followButton.setAttribute('aria-pressed', String(followPlayer));
}

function setFollowPlayer(value: boolean): void {
    followPlayer = value;
    if (followPlayer) focusOnVillager();
    syncFollowButton();
}

const followButton = createHudButton(copy.followOnLabel, 'hud-recenter hud-follow', () => {
    setFollowPlayer(!followPlayer);
});
followButton.setAttribute('aria-label', 'Stay focused on player');

function syncMuteButton(): void {
    muteButton.textContent = isMuted() ? copy.muteOffLabel : copy.muteOnLabel;
    muteButton.title = isMuted() ? 'Unmute sound' : 'Mute sound';
    muteButton.setAttribute('aria-pressed', String(isMuted()));
}

const muteButton = createHudButton(copy.muteOnLabel, 'hud-recenter hud-mute', () => {
    setMuted(!isMuted());
    if (!isMuted() && gameStarted) {
        unlockAudio();
        startAmbientMusic();
    }
    syncAmbientMusic();
    syncMuteButton();
});
muteButton.setAttribute('aria-label', 'Mute sound');

const newTownButton = createHudButton(copy.newTownButton, 'hud-recenter hud-new-town', () => {
    newRandomTown();
});
newTownButton.setAttribute('aria-label', 'New town');
newTownButton.title = 'Start a new random town';

const tutorialButton = createHudButton(copy.tutorialButton, 'hud-recenter hud-tutorial', () => {
    tutorial.open(0);
});
tutorialButton.setAttribute('aria-label', 'Show tutorial');
tutorialButton.title = 'Show tutorial';

syncFollowButton();
syncMuteButton();

let selectedTaskId: string | null = null;

// Create/resume the audio context inside a real gesture; later cues need this.
canvas.addEventListener('pointerdown', unlockAudio, { passive: true });

input.events.on('tile-clicked', ({ cell }) => {
    handleTileClick(cell);
});
input.events.on('task-clicked', ({ taskId }) => {
    handleTaskClick(taskId);
});
input.events.on('camera-manipulated', () => {
    dismissPanHint();
    if (followPlayer && finale.state === 'idle') {
        followPlayer = false;
        syncFollowButton();
    }
});

window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        clearSelection();
    }
});

// Villager reached a destination. No auto-interaction: player must click object again.
villager.events.on('arrived', () => {
    // Selection highlight stays (stand spots may still be valid).
    refreshSelectionHighlight();
});

taskEvents.on('task-completed', (task) => {
    const object = taskObjects.get(task.id);
    if (!object) return;
    const at = cellToWorld(getWorld(), task.cell);
    const position = new Vector3(at.x, at.y, at.z);
    if (task.kind === 'lamp' && object.glass) {
        lightLamp(object.glass, position);
        playFireWoosh();
        playLampChime();
    } else {
        object.root.visible = false; // mesh removal for snow/brambles
        // Raycaster ignores `visible`: mark it non-pickable so clicks fall
        // through to the tile mesh underneath (else cleared spots eat clicks).
        object.root.userData.pickable = false;
        if (worldRoot) input.setWorldRoot(worldRoot);
        if (task.kind === 'snow') playSnowClear();
        if (task.kind === 'bramble') playBrambleClear();
    }
    spawnBurst(scene, position, task.kind);
    if (task.kind === 'bramble') {
        const before = getScoreSummary().moves;
        refundMoves(2);
        const refunded = before - getScoreSummary().moves;
        if (refunded > 0) {
            hud.flashCounter('moves', -refunded);
        }
    }
    if (task.kind === 'snow' || task.kind === 'lamp') {
        hud.flashCounter(task.kind, -1);
    }
    if (selectedTaskId === task.id) clearSelection();
    else refreshSelectionHighlight();

    // Preload the finale baby model when one task remains so the card doesn't
    // flash the procedural placeholder first.
    const remaining = getTaskCounts();
    if (remaining.total - remaining.done <= 2) {
        preloadBabyPortraitModel();
        finale.preloadBabyModel();
        finale.preloadCast();
    }

    updateHud();
});

finale.events.on('finale-complete', () => {
    void (async () => {
        if (!scoreRecorded) {
            scoreRecorded = true;
            recordCompletion();
        }
        const summary = getScoreSummary();
        if (!babyPortrait) {
            try {
                babyPortrait = await ensureBabyPortraitReady();
            } catch (error) {
                console.warn('baby portrait failed to render; showing the verse alone', error);
            }
        }
        showBabyPortrait = babyPortrait !== null;
        hud.showFinale(summary, babyPortrait?.canvas);
    })();
});

taskEvents.on('all-tasks-complete', () => {
    // Let finale own camera drift.
    followPlayer = false;
    syncFollowButton();
    // Ensure the portrait model is warming even if the "1 left" trigger was missed.
    preloadBabyPortraitModel();
    finale.preloadBabyModel();
    finale.start();
});
const skipKeys = new Set(['Space', 'Enter', 'Escape']);
document.addEventListener('keydown', (event) => {
    if (skipKeys.has(event.code)) finale.skip();
});
window.addEventListener(
    'pointerdown',
    (event) => {
        if (event.button !== 0) return;
        if (!(finale.state === 'walking' || finale.state === 'revealing')) return;
        const target = event.target;
        if (target instanceof HTMLElement && target.closest('button, a, input, [role="button"]')) {
            return;
        }
        // Consume the tap so it skips the cutscene without also clicking the world.
        event.stopPropagation();
        finale.skip();
    },
    { capture: true },
);

// ===== 🏘️ WORLD =====
let worldRoot: Group | null = null;
let taskRoot: Group | null = null;
let taskObjects = new Map<string, TaskObject>();

function rebuildWorld(seed: number) {
    if (worldRoot) {
        scene.remove(worldRoot);
        disposeWorldGroup(worldRoot);
    }

    const world = generateWorld(seed);
    worldRoot = renderWorld(world);
    scene.add(worldRoot);
    setWorld(world);

    const tasks = scatterTasks(world);
    const built = createTaskObjects(world, tasks);
    taskRoot = built.group;
    taskObjects = built.objects;
    setTasks(tasks);
    resetEffects();
    motes.reset();
    sky.setStarBrightness(0);
    finale.reset();
    input.setWorldRoot(worldRoot.add(taskRoot));

    const par = computeGreedyTourPar();
    resetScore(par);
    clearSelection();
    hud.reset();
    showBabyPortrait = false;
    scoreRecorded = false;
    updateHud();

    // Start loading the finale models now (they're large) so the ending can
    // appear without pop-ins.
    preloadBabyPortraitModel();
    finale.preloadBabyModel();
    finale.preloadCast();

    villager.spawn(world.gate, world.gateDir);
    camera.setFocus(new Vector3(0, 0, 0));
    followPlayer = true;
    syncFollowButton();
    console.info(
        `[world] seed ${world.seed} — gate`,
        world.gate,
        'stable',
        world.stable,
        'par',
        par,
    );
}

function newRandomTown(): void {
    rebuildWorld(randomSeed());
}

function wireStartOverlay(): void {
    const overlay = document.getElementById('start-overlay');
    const startBtn = document.getElementById('start-game');
    const startMutedBtn = document.getElementById('start-game-muted');
    const title = overlay?.querySelector<HTMLElement>('.start-title');
    const tagline = overlay?.querySelector<HTMLElement>('.start-tagline');
    const prompt = overlay?.querySelector<HTMLElement>('.start-prompt');
    if (title) title.textContent = copy.title;
    if (tagline) tagline.textContent = copy.startTagline;
    if (prompt) prompt.textContent = copy.startPrompt;
    if (startBtn) startBtn.textContent = copy.startButton;
    if (startMutedBtn) startMutedBtn.textContent = copy.startMutedButton;

    // Start fetching the large finale models during the start overlay.
    preloadBabyPortraitModel();
    finale.preloadCast();

    const begin = (muted: boolean) => {
        preloadBabyPortraitModel();
        finale.preloadCast();
        setMuted(muted);
        syncMuteButton();
        unlockAudio();
        startAmbientMusic();
        syncAmbientMusic();
        overlay?.classList.add('hidden');
        gameStarted = true;
        if (tutorial.shouldAutoShow()) tutorial.open(0);
    };

    startBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        begin(false);
    });
    startMutedBtn?.addEventListener('click', (e) => {
        e.preventDefault();
        begin(true);
    });
}

rebuildWorld(config.seed);
addWorldDevGui(rebuildWorld);
addVillagerDevGui(villager);
addFinaleDevGui(finale);
wireStartOverlay();

// ===== 📈 STATS & CLOCK =====
const stats = new Stats();
stats.dom.style.display = import.meta.env.DEV && !compact ? 'block' : 'none';
document.body.appendChild(stats.dom);
const perfGui = addPerformanceGui(renderer, stats);
const post = createPostprocessing(renderer, scene, camera.instance);
// Size renderer/camera to actual drawing-buffer pixels before first frame.
// PassNode/BloomNode auto-size from renderer drawing buffer each frame.
camera.tick(renderer);

const timer = new Timer();
timer.connect(document);

function tick(timestamp: number) {
    requestAnimationFrame(tick);

    stats.begin();

    timer.update(timestamp);
    const dt = timer.getDelta();
    camera.tick(renderer);
    input.update(dt);
    villager.update(dt);
    if (followPlayer && finale.state === 'idle') {
        focusOnVillager();
    }
    updateEffects(dt);
    sky.update(dt);
    snow.update(dt);
    motes.update(dt);
    finale.update(dt);
    if (showBabyPortrait && babyPortrait) babyPortrait.update(dt);

    renderer.info.reset();
    post.render();
    stats.end();
    perfGui.update();
}

tick(0);
