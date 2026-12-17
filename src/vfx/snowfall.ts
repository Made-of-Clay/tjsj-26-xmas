import { InstancedBufferAttribute, Color, Sprite, Vector3, type Scene } from 'three';
import { SpriteNodeMaterial, type Node } from 'three/webgpu';
import {
    cos,
    float,
    fract,
    instancedBufferAttribute,
    length,
    mix,
    sin,
    smoothstep,
    uniform,
    uv,
    vec2,
    vec3,
} from 'three/tsl';
import { config } from '../config';
import { disableBloom } from './bloomChannels';
import { createRng } from '../world/rng';

export interface Snowfall {
    object: Sprite;
    /** Draw fewer flakes without rebuilding the buffer (mobile pass). */
    setCount(count: number): void;
    update(dt: number): void;
}

function linearColor(hex: string): Vector3 {
    const color = new Color(hex);
    return new Vector3(color.r, color.g, color.b);
}

/**
 * One GPU sprite cloud for the whole scene: TSL falls, drifts and wraps every
 * flake, so no per-frame attribute uploads are needed. The volume spans the
 * widest (zoomed-out) view; sprite sizes track zoom through the camera.
 */
export function createSnowfall(scene: Scene, count: number): Snowfall {
    const { area, height, fallSpeed, drift, minSize, maxSize, color, opacity } = config.vfx.snow;
    const rng = createRng(config.seed ^ 0x5f0e);
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);
    const shades = new Float32Array(count);

    for (let index = 0; index < count; index++) {
        positions[index * 3] = rng.range(-area / 2, area / 2);
        positions[index * 3 + 1] = rng.range(0, height);
        positions[index * 3 + 2] = rng.range(-area / 2, area / 2);
        speeds[index] = fallSpeed * rng.range(0.7, 1.35);
        phases[index] = rng.range(0, Math.PI * 2);
        sizes[index] = rng.range(minSize, maxSize);
        shades[index] = rng.next();
    }

    const positionAttribute = new InstancedBufferAttribute(positions, 3);
    const speedAttribute = new InstancedBufferAttribute(speeds, 1);
    const phaseAttribute = new InstancedBufferAttribute(phases, 1);
    const sizeAttribute = new InstancedBufferAttribute(sizes, 1);
    const shadeAttribute = new InstancedBufferAttribute(shades, 1);
    const time = uniform(0);

    const speed = instancedBufferAttribute<'float'>(speedAttribute, 'float');
    const phase = instancedBufferAttribute<'float'>(phaseAttribute, 'float');
    const shade = instancedBufferAttribute<'float'>(shadeAttribute, 'float');
    const base = instancedBufferAttribute<'vec3'>(positionAttribute, 'vec3');

    // fract() gives the same positive wrap as GLSL mod() for negative drifts.
    const wrap = (value: Node<'float'>, span: number, half: number) =>
        fract(value.add(half).div(span)).mul(span).sub(half);

    const material = new SpriteNodeMaterial({
        transparent: true,
        depthWrite: false,
        sizeAttenuation: true,
    });
    material.positionNode = vec3(
        wrap(
            base.x.add(sin(time.mul(0.35).add(phase)).mul(drift)).add(time.mul(0.04).mul(speed)),
            area,
            area * 0.5,
        ),
        wrap(base.y.sub(time.mul(speed)), height, 0),
        wrap(base.z.add(cos(time.mul(0.27).add(phase.mul(1.3))).mul(drift)), area, area * 0.5),
    );
    material.scaleNode = vec2(instancedBufferAttribute<'float'>(sizeAttribute, 'float'));
    material.colorNode = uniform(linearColor(color)).mul(mix(float(0.84), float(1.05), shade));
    disableBloom(material);
    material.opacityNode = float(1)
        .sub(smoothstep(0.24, 0.5, length(uv().sub(0.5))))
        .mul(opacity);

    const points = new Sprite(material);
    points.count = count;
    points.name = 'snowfall';
    points.frustumCulled = false; // TSL moves flakes outside the static bounds
    scene.add(points);

    return {
        object: points,
        setCount(next: number): void {
            points.count = Math.max(0, Math.min(count, Math.floor(next)));
        },
        update(dt: number): void {
            time.value += dt;
        },
    };
}
