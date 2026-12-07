import { Color, Group, PCFShadowMap, Timer, WebGLRenderer } from 'three';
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
import { addVillagerDevGui } from './villager/devGui';
import { setVillager } from './villager/villagerStore';
import { addWorldDevGui } from './world/devGui';
import { generateWorld } from './world/generateWorld';
import { disposeWorldGroup, renderWorld } from './world/renderWorld';
import { setWorld } from './world/worldStore';

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
const scene = getScene();
scene.background = new Color(config.visual.background);

/*
-- Example Usage --
const loadingManager = getLoadingManager();
const cheese: Promise<GLTF> = new Promise((resolve, reject) => {
    const loader = new GLTFLoader(loadingManager);
    loader.load('/models/cheese.glb', resolve, undefined, reject);
});
cheese.then((gltf) => scene.add(gltf.scene)).catch(console.error);
*/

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
input.events.on('tile-clicked', ({ cell }) => villager.moveTo(cell));

// ===== 🏘️ WORLD =====
let worldRoot: Group | null = null;

function rebuildWorld(seed: number) {
    if (worldRoot) {
        scene.remove(worldRoot);
        disposeWorldGroup(worldRoot);
    }

    const world = generateWorld(seed);
    worldRoot = renderWorld(world);
    scene.add(worldRoot);
    setWorld(world);
    input.setWorldRoot(worldRoot);
    villager.spawn(world.gate, world.gateDir);
    console.info(`[world] seed ${world.seed} — gate`, world.gate, 'stable', world.stable);
}

rebuildWorld(config.seed);
addWorldDevGui(rebuildWorld);
addVillagerDevGui(villager);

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

    renderer.render(scene, camera.instance);
    stats.end();
}

tick(0);
