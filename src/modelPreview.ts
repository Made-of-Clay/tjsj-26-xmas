import {
    AmbientLight,
    Box3,
    BoxGeometry,
    Color,
    DirectionalLight,
    GridHelper,
    Group,
    Mesh,
    MeshLambertMaterial,
    PerspectiveCamera,
    Scene,
    Vector3,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { WebGPURenderer } from 'three/webgpu';
import { MODEL_CATALOG, type ModelCatalogEntry } from './models/modelCatalog';

function frameObject(camera: PerspectiveCamera, controls: OrbitControls, object: Group): void {
    const box = new Box3().setFromObject(object);
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    if (!Number.isFinite(size.length()) || size.length() === 0) {
        center.set(0, 0.2, 0);
        size.set(1, 1, 1);
    }
    const maxDim = Math.max(size.x, size.y, size.z, 0.2);
    const dist = maxDim * 2.2;
    controls.target.copy(center);
    camera.position.set(center.x + dist * 0.7, center.y + dist * 0.55, center.z + dist * 0.7);
    camera.near = Math.max(0.01, dist / 100);
    camera.far = dist * 100;
    camera.updateProjectionMatrix();
    controls.update();
}

export async function runModelPreview(existingCanvas?: HTMLCanvasElement): Promise<void> {
    // Hide the game's start overlay if present.
    document.getElementById('start-overlay')?.classList.add('hidden');

    const root = document.createElement('div');
    root.style.cssText =
        'position:fixed;inset:0;display:flex;background:#1a1d24;color:#f2e9dc;font:14px/1.4 Inter,system-ui,sans-serif;';

    const sidebar = document.createElement('div');
    sidebar.style.cssText =
        'width:240px;min-width:180px;max-width:40vw;overflow:auto;border-right:1px solid #3a3f4a;padding:12px 10px;background:#14171d;box-sizing:border-box;';
    const title = document.createElement('div');
    title.textContent = 'Model Preview';
    title.style.cssText = 'font-size:16px;font-weight:700;margin:4px 6px 10px;';
    const hint = document.createElement('div');
    hint.textContent = 'Drag to tumble · scroll to zoom · right-drag to pan';
    hint.style.cssText = 'font-size:11px;opacity:0.7;margin:0 6px 12px;';
    sidebar.append(title, hint);

    const viewport = document.createElement('div');
    viewport.style.cssText = 'flex:1;position:relative;min-width:0;';
    const label = document.createElement('div');
    label.style.cssText =
        'position:absolute;left:12px;top:12px;padding:6px 10px;background:rgba(0,0,0,0.45);border-radius:8px;font-size:13px;pointer-events:none;';
    viewport.appendChild(label);

    root.append(sidebar, viewport);
    document.body.appendChild(root);

    const canvas = existingCanvas ?? document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.outline = 'none';
    viewport.appendChild(canvas);

    const renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL: true });
    await renderer.init();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const scene = new Scene();
    scene.background = new Color('#20242c');

    const camera = new PerspectiveCamera(50, 1, 0.05, 100);
    camera.position.set(2, 1.5, 2);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.target.set(0, 0.25, 0);

    scene.add(new AmbientLight('#ffffff', 1.1));
    const key = new DirectionalLight('#fff2d6', 1.8);
    key.position.set(3, 5, 2);
    scene.add(key);
    const fill = new DirectionalLight('#9db7ff', 0.7);
    fill.position.set(-3, 2, -2);
    scene.add(fill);

    const ground = new Mesh(
        new BoxGeometry(10, 0.1, 10),
        new MeshLambertMaterial({ color: '#2a2f38' }),
    );
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    scene.add(ground);
    scene.add(new GridHelper(10, 20, '#4a5260', '#343a45'));

    const entries: ModelCatalogEntry[] = MODEL_CATALOG;
    const groups: Group[] = [];
    const buttons: HTMLButtonElement[] = [];

    let activeIndex = -1;

    async function show(index: number): Promise<void> {
        if (index === activeIndex) return;
        activeIndex = index;
        for (const g of groups) g.visible = false;
        buttons.forEach((button, i) => {
            button.style.background = i === index ? '#3a5a7a' : 'transparent';
            button.style.color = i === index ? '#fff' : '#e6dccf';
        });

        const entry = entries[index];
        const group = groups[index];
        label.textContent = `${entry.name} (loading…)`;

        try {
            if (!group.userData.built) {
                const built = await entry.build();
                // Center the model on the preview pedestal and rest it on the ground.
                const box = new Box3().setFromObject(built);
                const center = box.getCenter(new Vector3());
                built.position.x -= center.x;
                built.position.z -= center.z;
                const box2 = new Box3().setFromObject(built);
                built.position.y -= box2.min.y;
                group.add(built);
                group.userData.built = true;
            }
            group.visible = true;
            frameObject(camera, controls, group);
            label.textContent = entry.name;
        } catch (error) {
            label.textContent = `${entry.name} (failed: ${String(error)})`;
        }
    }

    entries.forEach((entry, i) => {
        const holder = new Group();
        holder.visible = false;
        holder.userData.built = false;
        scene.add(holder);
        groups.push(holder);

        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = entry.name;
        button.style.cssText =
            'display:block;width:100%;text-align:left;padding:8px 10px;margin:2px 0;border:0;border-radius:8px;background:transparent;color:#e6dccf;cursor:pointer;font:inherit;';
        button.addEventListener('mouseenter', () => {
            if (activeIndex !== i) button.style.background = '#252a33';
        });
        button.addEventListener('mouseleave', () => {
            if (activeIndex !== i) button.style.background = 'transparent';
        });
        button.addEventListener('click', () => {
            void show(i);
        });
        sidebar.appendChild(button);
        buttons.push(button);
    });

    function resize(): void {
        const w = viewport.clientWidth;
        const h = viewport.clientHeight;
        if (w <= 0 || h <= 0) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize);
    resize();

    await show(0);

    function tick(): void {
        resize();
        controls.update();
        renderer.render(scene, camera);
        requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}
