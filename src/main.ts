import { Color, Group, PCFShadowMap, Timer, Vector3 } from 'three';
import { WebGPURenderer } from 'three/webgpu';
import Stats from 'stats.js';
import './style.css';
import { addLights } from './addLights';
import { addHelpers } from './addHelpers';
import { playClick, playLampChime, unlockAudio } from './audio/sfx';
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
import { Finale } from './finale/finale';
import { createBabyPortrait, type BabyPortrait } from './finale/babyPortrait';
import { addFinaleDevGui } from './finale/devGui';
import {
    completeTask,
    getTask,
    getTaskCounts,
    getTasks,
    isTaskReachable,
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
import { setWorld } from './world/worldStore';
import { cellToWorld } from './world/grid';
import { getWorld } from './world/worldStore';

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const compact = isCompactDevice();
const renderer = new WebGPURenderer({ canvas, antialias: true, alpha: true });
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
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
const scene = getScene();
scene.background = new Color(config.visual.background);

addLights();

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
// Create/resume the audio context inside a real gesture; later cues need this.
canvas.addEventListener('pointerdown', unlockAudio, { passive: true });
input.events.on('tile-clicked', ({ cell }) => {
    playClick();
    villager.moveTo(cell);
});
input.events.on('task-clicked', ({ cell, taskId }) => {
    const task = getTask(taskId);
    if (!task || task.state === 'done') return;
    // Already beside it (or standing on it): clear it now; else walk over first.
    playClick();
    if (isTaskReachable(villager.cell, task)) completeTask(taskId);
    else villager.moveAdjacentTo({ cell, taskId });
});

// Villager reached a task spot -> clear/lights it. Walking onto a task tile by
// accident (a plain tile click) clears it too, so the avatar never just stands
// on an unlit torch.
villager.events.on('arrived', ({ taskId, cell }) => {
    if (taskId) {
        completeTask(taskId);
        return;
    }
    const standingTask = getTasks().find(
        (task) => task.state === 'pending' && task.cell.x === cell.x && task.cell.z === cell.z,
    );
    if (standingTask) completeTask(standingTask.id);
});

taskEvents.on('task-completed', (task) => {
    const object = taskObjects.get(task.id);
    if (!object) return;
    const at = cellToWorld(getWorld(), task.cell);
    const position = new Vector3(at.x, at.y, at.z);
    if (task.kind === 'lamp' && object.glass) {
        lightLamp(object.glass, position);
        playLampChime();
    } else {
        object.root.visible = false; // mesh removal for snow/brambles
    }
    spawnBurst(scene, position, task.kind);
    hud.update(getTaskCounts());
});

// Step 05: the cutscene owns the banner from here on.
taskEvents.on('all-tasks-complete', () => finale.start());

// ===== 📋 TASKS (step 04) =====
const hud = createHud();

// ===== 🌟 FINALE (step 05) =====
const finale = new Finale(scene, camera);
finale.events.on('finale-started', () => hud.showSkipHint());
finale.events.on('star-brightness', (value) => sky.setStarBrightness(value));

// The ending card shows the swaddled baby. Its tiny renderer is built lazily on
// the first ending, so nothing is allocated (or drawn) until the finale plays.
let babyPortrait: BabyPortrait | null = null;
let showBabyPortrait = false;
finale.events.on('finale-complete', () => {
    if (!babyPortrait) {
        try {
            babyPortrait = createBabyPortrait();
        } catch (error) {
            console.warn('baby portrait failed to render; showing the verse alone', error);
        }
    }
    showBabyPortrait = babyPortrait !== null;
    hud.showFinale(babyPortrait?.canvas);
});
const skipKeys = new Set(['Space', 'Enter', 'Escape']);
document.addEventListener('keydown', (event) => {
    if (skipKeys.has(event.code)) finale.skip();
});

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
    hud.reset();
    showBabyPortrait = false;
    hud.update(getTaskCounts());

    villager.spawn(world.gate, world.gateDir);
    console.info(`[world] seed ${world.seed} — gate`, world.gate, 'stable', world.stable);
}

rebuildWorld(config.seed);
addWorldDevGui(rebuildWorld);
addVillagerDevGui(villager);
addFinaleDevGui(finale);

// ===== 📈 STATS & CLOCK =====
const stats = new Stats();
stats.dom.style.display = import.meta.env.DEV && !compact ? 'block' : 'none';
document.body.appendChild(stats.dom);
const perfGui = addPerformanceGui(renderer, stats);
const post = createPostprocessing(renderer, scene, camera.instance);
// Size renderer/camera/post to actual drawing-buffer pixels before first frame.
camera.tick(renderer);
post.setSize(canvas.width, canvas.height);

const timer = new Timer();
timer.connect(document);

function tick(timestamp: number) {
    requestAnimationFrame(tick);

    stats.begin();

    timer.update(timestamp);
    const dt = timer.getDelta();
    if (camera.tick(renderer)) post.setSize(canvas.width, canvas.height);
    input.update();
    villager.update(dt);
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
