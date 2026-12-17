import type { Renderer } from 'three/webgpu';

let lastWidth = 0;
let lastHeight = 0;
let lastPixelRatio = 0;

/**
 * Resize only when the logical size or pixel ratio actually changed. Comparing
 * canvas.width to clientWidth would resize every frame at pixel ratios > 1.
 */
export function resizeRendererToDisplaySize(renderer: Renderer): boolean {
    const canvas = renderer.domElement;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const pixelRatio = renderer.getPixelRatio();
    if (width === lastWidth && height === lastHeight && pixelRatio === lastPixelRatio) {
        return false;
    }
    renderer.setSize(width, height, false);
    lastWidth = width;
    lastHeight = height;
    lastPixelRatio = pixelRatio;
    return true;
}

/** Phones and small/coarse-pointer devices use the lighter VFX and shadow pass. */
export function isCompactDevice(): boolean {
    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const smallViewport = Math.min(window.innerWidth, window.innerHeight) <= 720;
    return coarsePointer || smallViewport;
}
