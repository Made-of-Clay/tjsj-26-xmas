import {
    AdditiveBlending,
    InstancedBufferAttribute,
    Color,
    DynamicDrawUsage,
    Sprite,
    Vector3,
    type Scene,
    type Vector3 as Vec3,
} from 'three';
import { SpriteNodeMaterial } from 'three/webgpu';
import { float, instancedBufferAttribute, length, smoothstep, uniform, uv, vec2 } from 'three/tsl';
import { config } from '../config';
import { TORCH_SCALE } from '../models/modelFactories';
import { disableBloom } from './bloomChannels';

interface Mote {
    x: number;
    y: number;
    z: number;
    vx: number;
    vz: number;
    vy: number;
    age: number;
    life: number;
    active: boolean;
}

export interface GlowMotes {
    object: Sprite;
    /** Drop active motes when the world is rebuilt. */
    reset(): void;
    update(dt: number): void;
}

function linearColor(hex: string): Vector3 {
    const color = new Color(hex);
    return new Vector3(color.r, color.g, color.b);
}

/**
 * Warm motes above each lit torch, pooled into a single additive TSL sprite
 * cloud. Emitter positions come from step 04's `getGlowEmitters()`.
 */
export function createGlowMotes(scene: Scene, getEmitters: () => readonly Vec3[]): GlowMotes {
    const { capacity, spawnRate, life, riseSpeed, size, color } = config.vfx.motes;
    const positions = new Float32Array(capacity * 3);
    const alphas = new Float32Array(capacity);
    const sizes = new Float32Array(capacity);
    const motes: Mote[] = Array.from({ length: capacity }, () => ({
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0,
        active: false,
    }));
    let spawnAccumulators = Array.from({ length: config.tasks.lamps }, () => 0);
    let cursor = 0;

    const positionAttribute = new InstancedBufferAttribute(positions, 3);
    const alphaAttribute = new InstancedBufferAttribute(alphas, 1);
    const sizeAttribute = new InstancedBufferAttribute(sizes, 1);
    positionAttribute.setUsage(DynamicDrawUsage);
    alphaAttribute.setUsage(DynamicDrawUsage);
    sizeAttribute.setUsage(DynamicDrawUsage);

    const material = new SpriteNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        sizeAttenuation: true,
    });
    material.positionNode = instancedBufferAttribute<'vec3'>(positionAttribute, 'vec3');
    material.scaleNode = vec2(instancedBufferAttribute<'float'>(sizeAttribute, 'float'));
    material.colorNode = uniform(linearColor(color));
    disableBloom(material);
    material.opacityNode = float(1)
        .sub(smoothstep(0.12, 0.5, length(uv().sub(0.5))))
        .mul(instancedBufferAttribute<'float'>(alphaAttribute, 'float'));

    const points = new Sprite(material);
    points.count = capacity;
    points.name = 'torch-motes';
    points.frustumCulled = false;
    scene.add(points);

    function spawn(emitter: Vec3): void {
        for (let attempt = 0; attempt < capacity; attempt++) {
            const index = (cursor + attempt) % capacity;
            const mote = motes[index];
            if (mote.active) continue;
            cursor = (index + 1) % capacity;
            mote.x = emitter.x + (Math.random() - 0.5) * 0.12;
            mote.y =
                emitter.y + (config.vfx.flame.baseY + 0.02 + Math.random() * 0.08) * TORCH_SCALE;
            mote.z = emitter.z + (Math.random() - 0.5) * 0.12;
            mote.vx = (Math.random() - 0.5) * 0.22;
            mote.vz = (Math.random() - 0.5) * 0.22;
            mote.vy = riseSpeed * (0.6 + Math.random() * 0.8);
            mote.age = 0;
            mote.life = life * (0.7 + Math.random() * 0.6);
            mote.active = true;
            sizes[index] = size * (0.65 + Math.random() * 0.8);
            return;
        }
    }

    return {
        object: points,
        reset(): void {
            for (const mote of motes) mote.active = false;
            alphas.fill(0);
            spawnAccumulators.fill(0);
            alphaAttribute.needsUpdate = true;
        },
        update(dt: number): void {
            const emitters = getEmitters();
            if (emitters.length !== spawnAccumulators.length) {
                spawnAccumulators = Array.from({ length: emitters.length }, () => 0);
            }

            const spawnChance = spawnRate * dt;
            for (let index = 0; index < emitters.length; index++) {
                spawnAccumulators[index] += spawnChance;
                while (spawnAccumulators[index] >= 1) {
                    spawnAccumulators[index] -= 1;
                    spawn(emitters[index]);
                }
            }

            for (let index = 0; index < capacity; index++) {
                const mote = motes[index];
                if (!mote.active) {
                    alphas[index] = 0;
                    continue;
                }
                mote.age += dt;
                if (mote.age >= mote.life) {
                    mote.active = false;
                    alphas[index] = 0;
                    continue;
                }
                mote.x += mote.vx * dt;
                mote.y += mote.vy * dt;
                mote.z += mote.vz * dt;
                mote.vy *= 1 - 0.25 * dt;
                positions[index * 3] = mote.x;
                positions[index * 3 + 1] = mote.y;
                positions[index * 3 + 2] = mote.z;
                const t = mote.age / mote.life;
                alphas[index] = Math.sin(Math.PI * t) * 0.85;
            }

            positionAttribute.needsUpdate = true;
            alphaAttribute.needsUpdate = true;
            sizeAttribute.needsUpdate = true;
        },
    };
}
