import { Color, DoubleSide, Vector3 } from 'three';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import {
    clamp,
    float,
    mix,
    positionGeometry,
    sin,
    cos,
    smoothstep,
    time,
    uniform,
    vec3,
} from 'three/tsl';
import { config } from '../config';

function linearColor(hex: string): Vector3 {
    const color = new Color(hex);
    return new Vector3(color.r, color.g, color.b);
}

/**
 * TSL flame for a lit torch head. The cone geometry stays low-poly; the shader
 * adds a rising wave, a vertical heat gradient and a soft tip fade so the head
 * reads as fire rather than a uniformly glowing lump.
 */
export function createFlameMaterial(phase: number): MeshLambertNodeMaterial {
    const { baseY, height, coreColor, edgeColor, intensity, flickerSpeed, wobble } =
        config.vfx.flame;
    const core = uniform(linearColor(coreColor));
    const edge = uniform(linearColor(edgeColor));
    const brightness = uniform(intensity);

    const material = new MeshLambertNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
    });

    material.positionNode = (() => {
        const point = positionGeometry;
        const h = clamp(point.y.sub(baseY).div(height), 0, 1);
        const sway = h.mul(h).mul(wobble);
        const stretch = sin(time.mul(flickerSpeed * 1.31).add(phase * 2.3))
            .mul(0.08)
            .add(1);
        return vec3(
            point.x.add(sin(time.mul(flickerSpeed).add(phase)).mul(sway)),
            float(baseY).add(point.y.sub(baseY).mul(stretch)),
            point.z.add(cos(time.mul(flickerSpeed * 0.83).add(phase * 1.7)).mul(sway)),
        );
    })();

    // Only the emissive channel feeds the bloom MRT. Diffuse stays black, so
    // the flame is unlit but the post pass can isolate it from snow and stars.
    material.colorNode = vec3(0);
    material.emissiveNode = (() => {
        const point = positionGeometry;
        const h = clamp(point.y.sub(baseY).div(height), 0, 1);
        const heat = float(1).sub(h).pow(0.7);
        const pulse = sin(time.mul(flickerSpeed * 1.7).add(phase))
            .mul(0.12)
            .add(1);
        return mix(vec3(edge), vec3(core), heat).mul(brightness).mul(pulse);
    })();

    material.opacityNode = (() => {
        const h = clamp(positionGeometry.y.sub(baseY).div(height), 0, 1);
        return smoothstep(0, 0.14, h).mul(float(1).sub(smoothstep(0.7, 1, h).mul(0.4)));
    })();

    return material;
}
