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
 * Fixed-angle isometric camera. Zoom + pan only: no rotate, no tumble.
 * The frustum guarantees the smaller viewport dimension spans
 * `config.camera.baseViewSpan` world units at zoom 1.
 */
export class ProjectCamera {
    instance: OrthographicCamera;
    #canvas: HTMLCanvasElement;
    #zoom: number;
    /** World point the view centres on; origin until moved by pan/drift. */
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
     * Recentre the view without changing the isometric angle. Used for
     * scripted drift and the recenter button.
     */
    setFocus(focus: Vector3): void {
        this.#focus.copy(focus);
        this.#clampFocus();
        this.instance.position.copy(this.#focus).add(this.#offset);
        this.instance.lookAt(this.#focus);
    }

    getFocus(): Vector3 {
        return this.#focus.clone();
    }

    /** Pan in screen-pixel space (drag delta). Positive dx moves view with pointer. */
    panByPixels(dx: number, dy: number): void {
        if (dx === 0 && dy === 0) return;
        const width = Math.max(1, this.#canvas.clientWidth);
        const height = Math.max(1, this.#canvas.clientHeight);
        const worldPerPixelX =
            (this.instance.right - this.instance.left) / (this.instance.zoom * width);
        const worldPerPixelY =
            (this.instance.top - this.instance.bottom) / (this.instance.zoom * height);

        // Camera local axes in world space.
        const right = new Vector3();
        const up = new Vector3();
        this.instance.matrixWorld.extractBasis(right, up, new Vector3());
        // Move focus opposite to pointer drag so the world follows the pointer.
        this.#focus.addScaledVector(right, -dx * worldPerPixelX);
        this.#focus.addScaledVector(up, dy * worldPerPixelY);
        this.#clampFocus();
        this.instance.position.copy(this.#focus).add(this.#offset);
        this.instance.lookAt(this.#focus);
    }

    #clampFocus(): void {
        const limit = config.camera.panLimit;
        this.#focus.x = Math.max(-limit, Math.min(limit, this.#focus.x));
        this.#focus.z = Math.max(-limit, Math.min(limit, this.#focus.z));
        // keep y at 0 (ground plane focus)
        this.#focus.y = 0;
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
        this.#clampFocus();
        this.instance.position.copy(this.#focus).add(this.#offset);
        this.instance.lookAt(this.#focus);
    }

    /** Returns true when the canvas resized, so postprocessing can follow. */
    tick(renderer: Renderer): boolean {
        const resized = resizeRendererToDisplaySize(renderer);
        if (resized) this.resize(this.#canvas.clientWidth, this.#canvas.clientHeight);
        return resized;
    }
}
