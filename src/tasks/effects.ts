import {
    AdditiveBlending,
    InstancedBufferAttribute,
    Color,
    DynamicDrawUsage,
    Mesh,
    NormalBlending,
    PointLight,
    Sprite,
    Vector3,
    type Blending,
    type Scene,
} from 'three';
import { SpriteNodeMaterial, type UniformNode } from 'three/webgpu';
import { float, instancedBufferAttribute, smoothstep, uniform, uv, vec2, length } from 'three/tsl';
import { config } from '../config';
import { disableBloom } from '../vfx/bloomChannels';
import { createFlameMaterial } from '../vfx/flameMaterial';
import type { Task } from './types';

interface BurstStyle {
    count: number;
    life: number;
    color: string;
    size: number;
    /** Horizontal kick. */
    speed: number;
    /** Initial upward kick. */
    lift: number;
    gravity: number;
    blending: Blending;
    /** Sparkle frequency; 0 disables twinkling. */
    twinkle: number;
}

const BURST_STYLES: Record<Task['kind'], BurstStyle> = {
    // Soft white poof that hangs, then settles like disturbed snow.
    snow: {
        count: 22,
        life: 0.8,
        color: '#eaf3ff',
        size: 0.095,
        speed: 0.65,
        lift: 0.85,
        gravity: 2.2,
        blending: NormalBlending,
        twinkle: 0,
    },
    // Sharp brown twig snap: fast, low and heavy.
    bramble: {
        count: 16,
        life: 0.55,
        color: '#8a6744',
        size: 0.055,
        speed: 1.35,
        lift: 1.1,
        gravity: 4.5,
        blending: NormalBlending,
        twinkle: 0,
    },
    // Warm chime sparkle: floats up, flickers, then fades.
    lamp: {
        count: 20,
        life: 0.95,
        color: '#ffd28a',
        size: 0.055,
        speed: 0.45,
        lift: 1.45,
        gravity: 0.35,
        blending: AdditiveBlending,
        twinkle: 9,
    },
};

interface Burst {
    sprite: Sprite;
    attribute: InstancedBufferAttribute;
    positions: Float32Array;
    fade: UniformNode<'float'>;
    velocities: Array<{ x: number; y: number; z: number }>;
    style: BurstStyle;
    age: number;
    phase: number;
}

interface LampLight {
    light: PointLight;
    age: number;
    target: number;
}

const bursts: Burst[] = [];
/** Lit-lamp positions for step 07's glow motes. Cleared on world rebuild. */
const glowEmitters: Vector3[] = [];
const lampLights: LampLight[] = [];

export function getGlowEmitters(): readonly Vector3[] {
    return glowEmitters;
}

function linearColor(hex: string): Vector3 {
    const color = new Color(hex);
    return new Vector3(color.r, color.g, color.b);
}

function disposeBurst(burst: Burst): void {
    burst.sprite.parent?.remove(burst.sprite);
    burst.sprite.material.dispose();
}

function disposeLampLight(entry: LampLight): void {
    entry.light.parent?.remove(entry.light);
    entry.light.dispose();
}

export function resetEffects(): void {
    glowEmitters.length = 0;
    for (const burst of bursts) disposeBurst(burst);
    bursts.length = 0;
    for (const entry of lampLights) disposeLampLight(entry);
    lampLights.length = 0;
}

/** One-shot burst: instanced TSL sprites that drift and fade (one draw call). */
export function spawnBurst(scene: Scene, position: Vector3, kind: Task['kind']): void {
    const style = BURST_STYLES[kind];
    const positions = new Float32Array(style.count * 3);
    for (let index = 0; index < style.count; index++) {
        positions[index * 3] = position.x;
        positions[index * 3 + 1] = position.y + 0.2;
        positions[index * 3 + 2] = position.z;
    }
    const attribute = new InstancedBufferAttribute(positions, 3);
    attribute.setUsage(DynamicDrawUsage);

    const fade = uniform(1);
    const material = new SpriteNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: style.blending,
        sizeAttenuation: true,
    });
    material.positionNode = instancedBufferAttribute<'vec3'>(attribute, 'vec3');
    material.scaleNode = vec2(style.size);
    material.colorNode = uniform(linearColor(style.color));
    disableBloom(material);
    material.opacityNode = float(1)
        .sub(smoothstep(0.24, 0.5, length(uv().sub(0.5))))
        .mul(fade);

    const sprite = new Sprite(material);
    sprite.count = style.count;
    sprite.frustumCulled = false;
    scene.add(sprite);

    const velocities: Burst['velocities'] = [];
    for (let index = 0; index < style.count; index++) {
        const angle = (index / style.count) * Math.PI * 2;
        const speed = style.speed * (0.7 + (index % 3) * 0.25);
        velocities.push({
            x: Math.cos(angle) * speed,
            y: style.lift * (0.75 + (index % 4) * 0.16),
            z: Math.sin(angle) * speed,
        });
    }
    bursts.push({
        sprite,
        attribute,
        positions,
        fade,
        velocities,
        style,
        age: 0,
        phase: Math.random() * Math.PI * 2,
    });
}

/** Advance bursts; call once per frame from the main tick. */
export function updateEffects(dt: number): void {
    // Fade in lamp point lights so the cozy glow arrives with the flame.
    const cfg = config.vfx.lampLight;
    for (const entry of lampLights) {
        entry.target = cfg.intensity;
        entry.light.color.set(cfg.color);
        entry.light.distance = cfg.distance;
        entry.light.decay = cfg.decay;
        entry.light.position.y = cfg.height;
        if (cfg.fadeIn <= 0) {
            entry.light.intensity = entry.target;
            continue;
        }
        if (entry.age < cfg.fadeIn) {
            entry.age += dt;
            const t = Math.min(1, entry.age / cfg.fadeIn);
            // Smoothstep ease-out: quick warm-up, gentle settle.
            entry.light.intensity = entry.target * t * t * (3 - 2 * t);
        } else {
            entry.light.intensity = entry.target;
        }
    }

    for (let index = bursts.length - 1; index >= 0; index--) {
        const burst = bursts[index];
        burst.age += dt;
        const t = burst.age / burst.style.life;

        if (t >= 1) {
            disposeBurst(burst);
            bursts.splice(index, 1);
            continue;
        }

        for (let particle = 0; particle < burst.style.count; particle++) {
            const velocity = burst.velocities[particle];
            const at = particle * 3;
            burst.positions[at] += velocity.x * dt;
            burst.positions[at + 1] += velocity.y * dt;
            burst.positions[at + 2] += velocity.z * dt;
            velocity.y -= burst.style.gravity * dt;
        }
        burst.attribute.needsUpdate = true;

        const twinkle =
            burst.style.twinkle === 0
                ? 1
                : 0.7 + 0.3 * Math.sin(burst.age * burst.style.twinkle + burst.phase);
        burst.fade.value = (1 - t) * twinkle;
    }
}

/** Light a torch (task kind "lamp") and register it for step 07's glow motes. */
export function lightLamp(glass: Mesh, position: Vector3): void {
    // The dark unlit material is shared, so swap it rather than mutating it.
    glass.material = createFlameMaterial(position.x * 1.7 + position.z * 0.9);
    const lightPos = position.clone();
    glowEmitters.push(lightPos);

    // Real cozy light on nearby tiles/props/avatar (no shadows). Distance 2.6
    // reaches the far tangent of adjacent tiles (center-to-center 1 + half tile 0.5 = 1.5, plus margin).
    const { color, intensity, distance, decay, height, fadeIn } = config.vfx.lampLight;
    const light = new PointLight(color, 0, distance, decay);
    // Add as child of the torch root (world-positioned, uniformly scaled).
    // Local coords avoid double-applying the root transform.
    const root = glass.parent;
    const scale = root?.scale.x ?? 1;
    light.position.set(0, height / scale, 0);
    light.castShadow = false;
    root?.add(light);
    lampLights.push({ light, age: 0, target: intensity });
    // Instant-on when fade is disabled.
    if (fadeIn <= 0) light.intensity = intensity;
}
