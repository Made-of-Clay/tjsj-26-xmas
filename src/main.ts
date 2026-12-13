import { Color, Group, PCFShadowMap, Timer, Vector3, WebGLRenderer } from 'three';
import Stats from 'stats.js';
import './style.css';
import { addLights } from './addLights';
import { addHelpers } from './addHelpers';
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
    isTaskReachable,
    setTasks,
    taskEvents,
} from './tasks/taskStore';
import { scatterTasks } from './tasks/scatterTasks';
import { createTaskObjects, type TaskObject } from './tasks/taskMeshes';
import { lightLamp, resetEffects, spawnBurst, updateEffects } from './tasks/effects';
import { addWorldDevGui } from './world/devGui';
import { generateWorld } from './world/generateWorld';
import { disposeWorldGroup, renderWorld } from './world/renderWorld';
import { setWorld } from './world/worldStore';
import { cellToWorld } from './world/grid';
import { getWorld } from './world/worldStore';

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
const scene = getScene();
scene.background = new Color(config.visual.background);

addLights();

const camera = new ProjectCamera(canvas);
scene.add(camera.instance);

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
input.events.on('tile-clicked', ({ cell }) => villager.moveTo(cell));
input.events.on('task-clicked', ({ cell, taskId }) => {
    const task = getTask(taskId);
    if (!task || task.state === 'done') return;
    // Already beside it (or standing on it): clear it now; else walk over first.
    if (isTaskReachable(villager.cell, task)) completeTask(taskId);
    else villager.moveAdjacentTo({ cell, taskId });
});

// Villager reached a task spot -> clear/lights it.
villager.events.on('arrived', ({ taskId }) => {
    if (taskId) completeTask(taskId);
});

taskEvents.on('task-completed', (task) => {
    const object = taskObjects.get(task.id);
    if (!object) return;
    const at = cellToWorld(getWorld(), task.cell);
    const position = new Vector3(at.x, at.y, at.z);
    if (task.kind === 'lamp' && object.glass) {
        lightLamp(object.glass, position);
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
document.body.appendChild(stats.dom);

const timer = new Timer();
timer.connect(document);

function tick(timestamp: number) {
    requestAnimationFrame(tick);

    stats.begin();

    timer.update(timestamp);
    camera.tick(renderer);
    input.update();
    villager.update(timer.getDelta());
    updateEffects(timer.getDelta(), scene);
    finale.update(timer.getDelta());
    if (showBabyPortrait && babyPortrait) babyPortrait.update(timer.getDelta());

    renderer.render(scene, camera.instance);
    stats.end();
}

tick(0);
