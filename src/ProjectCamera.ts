import { OrthographicCamera, Vector3 } from 'three';
import type { Renderer } from 'three/webgpu';
import { config } from './config';
import { resizeRendererToDisplaySize } from './helpers/responsiveness';

const DEG = Math.PI / 180;

function clampZoom(zoom: number): number {
    return Math.min(config.camera.maxZoom, Math.max(config.camera.minZoom, zoom));
}

function initialZoom(width: number, height: number): number {
    const minViewport = Math.min(width, height);
    for (const step of config.camera.initialZoomByViewport) {
        if (minViewport <= step.maxViewport) return clampZoom(step.zoom);
    }
    return clampZoom(config.camera.initialZoomByViewport.at(-1)?.zoom ?? 1);
}

/**
 * Fixed-angle isometric camera. Zoom only: no rotate, no pan.
 * The frustum guarantees the smaller viewport dimension spans
 * `config.camera.baseViewSpan` world units at zoom 1.
 */
export class ProjectCamera {
    instance: OrthographicCamera;
    #canvas: HTMLCanvasElement;
    #zoom: number;
    /** World point the view centres on; origin until a scripted drift moves it. */
    #focus = new Vector3();
    /** Camera offset from the focus, fixed by the isometric direction. */
    #offset = new Vector3();

    constructor(canvas: HTMLCanvasElement) {
        this.#canvas = canvas;

        const { elevationDeg, azimuthDeg, distance, near, far } = config.camera;
        const elevation = elevationDeg * DEG;
        const azimuth = azimuthDeg * DEG;
        const horizontal = Math.cos(elevation) * distance;

        this.instance = new OrthographicCamera(-1, 1, 1, -1, near, far);
        this.#offset.set(
            Math.sin(azimuth) * horizontal,
            Math.sin(elevation) * distance,
            Math.cos(azimuth) * horizontal,
        );
        this.instance.position.copy(this.#offset);
        this.instance.lookAt(this.#focus);

        this.#zoom = initialZoom(canvas.clientWidth, canvas.clientHeight);
        this.resize(canvas.clientWidth, canvas.clientHeight);
    }

    get zoom(): number {
        return this.#zoom;
    }

    setZoom(zoom: number): void {
        const next = clampZoom(zoom);
        if (next === this.#zoom) return;
        this.#zoom = next;
        this.instance.zoom = next;
        this.instance.updateProjectionMatrix();
    }

    zoomBy(factor: number): void {
        if (!Number.isFinite(factor) || factor <= 0) return;
        this.setZoom(this.#zoom * factor);
    }

    /**
     * Recentre the view without changing the isometric angle. Step 05's
     * scripted drift uses this; player controls stay zoom-only.
     */
    setFocus(focus: Vector3): void {
        this.#focus.copy(focus);
        this.instance.position.copy(this.#focus).add(this.#offset);
        this.instance.lookAt(this.#focus);
    }

    getFocus(): Vector3 {
        return this.#focus.clone();
    }

    resize(width: number, height: number): void {
        const aspect = width / Math.max(1, height);
        const span = config.camera.baseViewSpan;
        const worldWidth = aspect >= 1 ? span * aspect : span;
        const worldHeight = aspect >= 1 ? span : span / aspect;

        this.instance.left = -worldWidth / 2;
        this.instance.right = worldWidth / 2;
        this.instance.top = worldHeight / 2;
        this.instance.bottom = -worldHeight / 2;
        this.instance.zoom = this.#zoom;
        this.instance.updateProjectionMatrix();
    }

    /** Returns true when the canvas resized, so postprocessing can follow. */
    tick(renderer: Renderer): boolean {
        const resized = resizeRendererToDisplaySize(renderer);
        if (resized) this.resize(this.#canvas.clientWidth, this.#canvas.clientHeight);
        return resized;
    }
}
