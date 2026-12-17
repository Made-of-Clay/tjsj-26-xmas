import { ACESFilmicToneMapping, NormalBlending, type OrthographicCamera, type Scene } from 'three';
import { BlendMode } from 'three/webgpu';
import { RenderPipeline, type WebGPURenderer } from 'three/webgpu';
import { emissive, mrt, output, pass, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { config } from '../config';
import { getGui } from '../getGui';

export interface Postprocessing {
    setSize(width: number, height: number): void;
    render(): void;
}

/**
 * Emissive torch flames and the guiding star are the only sources bright enough
 * to cross the bloom threshold; the cool snow and moonlit tiles stay crisp.
 */
export function createPostprocessing(
    renderer: WebGPURenderer,
    scene: Scene,
    camera: OrthographicCamera,
): Postprocessing {
    const { threshold, strength, radius, exposure } = config.vfx.bloom;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = exposure;

    const scenePass = pass(scene, camera);
    // Selective bloom: only materials that write emissive (lit flames and the
    // finale star) land in this attachment, so snow and tiles never bloom.
    const mrtNode = mrt({
        output,
        emissive: vec4(emissive, output.a),
    });
    mrtNode.setBlendMode('emissive', new BlendMode(NormalBlending));
    scenePass.setMRT(mrtNode);

    const sceneColor = scenePass.getTextureNode('output');
    const emissivePass = scenePass.getTextureNode('emissive');
    const bloomNode = bloom(emissivePass, strength, radius, threshold);

    const pipeline = new RenderPipeline(renderer);
    pipeline.outputNode = sceneColor.add(bloomNode);

    const folder = getGui().addFolder('Bloom');
    folder.add(bloomNode.threshold, 'value', 0, 1.2, 0.01).name('Threshold');
    folder.add(bloomNode.strength, 'value', 0, 2, 0.01).name('Strength');
    folder.add(bloomNode.radius, 'value', 0, 1, 0.01).name('Radius');
    folder.add(renderer, 'toneMappingExposure', 0.4, 2, 0.05).name('Exposure');

    // Bloom allocates its blur materials on the first render. It also resizes
    // itself from the renderer drawing buffer every frame, so only the scene pass
    // needs an explicit size (in drawing-buffer pixels).
    let ready = false;
    let pendingSize: { width: number; height: number } | null = null;

    return {
        setSize(width: number, height: number): void {
            pendingSize = { width, height };
            if (ready) {
                scenePass.setSize(width, height);
                pendingSize = null;
            }
        },
        render(): void {
            if (!ready) {
                pipeline.render();
                ready = true;
                if (pendingSize) {
                    scenePass.setSize(pendingSize.width, pendingSize.height);
                    pendingSize = null;
                }
                return;
            }
            if (pendingSize) {
                scenePass.setSize(pendingSize.width, pendingSize.height);
                pendingSize = null;
            }
            pipeline.render();
        },
    };
}
