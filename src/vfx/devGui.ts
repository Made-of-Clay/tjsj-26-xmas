import type { WebGPURenderer } from 'three/webgpu';
import type Stats from 'stats.js';
import { getGui } from '../getGui';

export interface PerformanceGui {
    /** Refresh the live draw-call readout after each frame. */
    update(): void;
}

/** Dev-only visibility: live draw-call/triangle counts plus a stats.js toggle. */
export function addPerformanceGui(renderer: WebGPURenderer, stats: Stats): PerformanceGui {
    const folder = getGui().addFolder('Performance');
    const state = {
        fpsMeter: stats.dom.style.display !== 'none',
        calls: 0,
        triangles: 0,
        log(): void {
            console.info(
                `[perf] ${renderer.info.render.drawCalls} draw calls, ` +
                    `${renderer.info.render.triangles} triangles, ` +
                    `${renderer.getPixelRatio()}x pixel ratio`,
            );
        },
    };
    folder
        .add(state, 'fpsMeter')
        .name('FPS meter')
        .onChange((show: boolean) => {
            stats.dom.style.display = show ? 'block' : 'none';
        });
    folder.add(state, 'calls').name('Draw calls').listen();
    folder.add(state, 'triangles').name('Triangles').listen();
    folder.add(state, 'log').name('Log draw calls');

    return {
        update(): void {
            state.calls = renderer.info.render.drawCalls;
            state.triangles = renderer.info.render.triangles;
        },
    };
}
