import {
    AdditiveBlending,
    BufferAttribute,
    BufferGeometry,
    Color,
    Mesh,
    MeshLambertMaterial,
    Points,
    PointsMaterial,
    type Scene,
    type Vector3,
} from 'three';
import type { Task } from './types';

const BURST_PARTICLES = 14;
const BURST_LIFE = 0.6;
const LIT_GLASS = '#ffca7a';

const BURST_COLORS = {
    snow: '#ffffff',
    bramble: '#4b3a2a',
    lamp: '#ffca7a',
};

interface Burst {
    points: Points;
    velocities: Array<{ x: number; y: number; z: number }>;
    age: number;
}

const bursts: Burst[] = [];
/** Lit-lamp positions for step 07's glow motes. Cleared on world rebuild. */
const glowEmitters: Vector3[] = [];

export function getGlowEmitters(): readonly Vector3[] {
    return glowEmitters;
}

export function resetEffects(): void {
    glowEmitters.length = 0;
}

/** One-shot placeholder burst: a puff of points that falls and fades. */
export function spawnBurst(scene: Scene, position: Vector3, kind: Task['kind']): void {
    const geometry = new BufferGeometry();
    const positions = new Float32Array(BURST_PARTICLES * 3);
    for (let index = 0; index < BURST_PARTICLES; index++) {
        positions[index * 3] = position.x;
        positions[index * 3 + 1] = position.y + 0.2;
        positions[index * 3 + 2] = position.z;
    }
    geometry.setAttribute('position', new BufferAttribute(positions, 3));

    const material = new PointsMaterial({
        color: new Color(BURST_COLORS[kind]),
        size: 0.08,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: AdditiveBlending,
    });
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    scene.add(points);

    const velocities: Burst['velocities'] = [];
    for (let index = 0; index < BURST_PARTICLES; index++) {
        const angle = (index / BURST_PARTICLES) * Math.PI * 2;
        const speed = 0.7 + (index % 3) * 0.25;
        velocities.push({
            x: Math.cos(angle) * speed,
            y: 1.1 + (index % 4) * 0.2,
            z: Math.sin(angle) * speed,
        });
    }
    bursts.push({ points, velocities, age: 0 });
}

/** Advance bursts; call once per frame from the main tick. */
export function updateEffects(dt: number, scene: Scene): void {
    for (let index = bursts.length - 1; index >= 0; index--) {
        const burst = bursts[index];
        burst.age += dt;
        const t = burst.age / BURST_LIFE;

        if (t >= 1) {
            scene.remove(burst.points);
            burst.points.geometry.dispose();
            (burst.points.material as PointsMaterial).dispose();
            bursts.splice(index, 1);
            continue;
        }

        const attribute = burst.points.geometry.getAttribute('position') as BufferAttribute;
        for (let particle = 0; particle < BURST_PARTICLES; particle++) {
            const velocity = burst.velocities[particle];
            attribute.setX(particle, attribute.getX(particle) + velocity.x * dt);
            attribute.setY(particle, attribute.getY(particle) + velocity.y * dt);
            attribute.setZ(particle, attribute.getZ(particle) + velocity.z * dt);
            velocity.y -= 2.4 * dt;
        }
        attribute.needsUpdate = true;
        (burst.points.material as PointsMaterial).opacity = 1 - t;
    }
}

/** Swap an unlit lamp head to its emissive look and register it for step 07's motes. */
export function lightLamp(glass: Mesh, position: Vector3): void {
    const material = glass.material as MeshLambertMaterial;
    material.color.set(LIT_GLASS);
    material.emissive.set(LIT_GLASS);
    material.emissiveIntensity = 1.4;
    glowEmitters.push(position.clone());
}
