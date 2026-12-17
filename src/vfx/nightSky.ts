import {
    AdditiveBlending,
    BackSide,
    InstancedBufferAttribute,
    Color,
    Mesh,
    SphereGeometry,
    Sprite,
    Vector3,
    type Scene,
} from 'three';
import { MeshBasicNodeMaterial, SpriteNodeMaterial } from 'three/webgpu';
import {
    clamp,
    float,
    instancedBufferAttribute,
    length,
    mix,
    normalize,
    positionWorld,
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

export interface NightSky {
    object: Mesh;
    /** 0 = quiet night, 1 = the guiding star's finale reveal. */
    setStarBrightness(value: number): void;
    update(dt: number): void;
}

function linearColor(hex: string): Vector3 {
    const color = new Color(hex);
    return new Vector3(color.r, color.g, color.b);
}

/** Gradient dome plus a seeded star field behind the world (two draw calls). */
export function createNightSky(scene: Scene): NightSky {
    const { radius, topColor, bottomColor, starColor, starCount, starSize, starBrightness } =
        config.vfx.sky;

    const domeMaterial = new MeshBasicNodeMaterial({
        side: BackSide,
        depthWrite: false,
        depthTest: false,
    });
    const top = uniform(linearColor(topColor));
    const bottom = uniform(linearColor(bottomColor));
    // The isometric view sees the lower hemisphere of the dome. Map that band
    // across the gradient instead of using the usual horizon-only mix.
    const h = clamp(normalize(positionWorld).y.add(0.9).div(1.15), 0, 1);
    domeMaterial.colorNode = mix(vec3(bottom), vec3(top), h.mul(h).mul(float(3).sub(h.mul(2))));
    disableBloom(domeMaterial);

    const dome = new Mesh(new SphereGeometry(radius, 32, 16), domeMaterial);
    dome.name = 'night-sky';
    dome.renderOrder = -100;
    dome.frustumCulled = false;
    scene.add(dome);

    // Put the stars on the far side of the fixed isometric view, beyond the map.
    const elevation = (config.camera.elevationDeg * Math.PI) / 180;
    const azimuth = (config.camera.azimuthDeg * Math.PI) / 180;
    const away = new Vector3(
        Math.sin(azimuth) * Math.cos(elevation),
        Math.sin(elevation),
        Math.cos(azimuth) * Math.cos(elevation),
    ).negate();
    const rng = createRng(config.seed ^ 0x51a7);
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    // Scatter stars across a cone aimed at the view, sized for the widest zoom.
    const right = new Vector3().crossVectors(away, new Vector3(0, 1, 0)).normalize();
    const up = new Vector3().crossVectors(right, away).normalize();
    const coneRadius = (config.camera.baseViewSpan / config.camera.minZoom) * 0.55;
    const direction = new Vector3();
    for (let index = 0; index < starCount; index++) {
        const distance = Math.sqrt(rng.next()) * coneRadius;
        const angle = rng.range(0, Math.PI * 2);
        direction
            .copy(away)
            .addScaledVector(right, Math.cos(angle) * distance)
            .addScaledVector(up, Math.sin(angle) * distance)
            .normalize()
            .multiplyScalar(radius - 2);
        positions[index * 3] = direction.x;
        positions[index * 3 + 1] = direction.y;
        positions[index * 3 + 2] = direction.z;
        sizes[index] = starSize * rng.range(0.65, 1.5);
        phases[index] = rng.range(0, Math.PI * 2);
    }

    const positionAttribute = new InstancedBufferAttribute(positions, 3);
    const sizeAttribute = new InstancedBufferAttribute(sizes, 1);
    const phaseAttribute = new InstancedBufferAttribute(phases, 1);
    const timeUniform = uniform(0);
    const brightness = uniform(starBrightness);

    const starMaterial = new SpriteNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        sizeAttenuation: true,
    });
    starMaterial.positionNode = instancedBufferAttribute<'vec3'>(positionAttribute, 'vec3');
    starMaterial.scaleNode = vec2(instancedBufferAttribute<'float'>(sizeAttribute, 'float'));
    starMaterial.colorNode = uniform(linearColor(starColor));
    disableBloom(starMaterial);
    const phase = instancedBufferAttribute<'float'>(phaseAttribute, 'float');
    starMaterial.opacityNode = float(1)
        .sub(smoothstep(0.18, 0.5, length(uv().sub(0.5))))
        .mul(float(0.6).add(sin(timeUniform.mul(1.1).add(phase)).mul(0.4)))
        .mul(brightness);

    const stars = new Sprite(starMaterial);
    stars.count = starCount;
    stars.name = 'night-stars';
    // Opaque world geometry writes depth first; stars only show through gaps.
    stars.frustumCulled = false;
    scene.add(stars);

    let targetBrightness = starBrightness;

    return {
        object: dome,
        setStarBrightness(value: number): void {
            targetBrightness = starBrightness * (1 + Math.max(0, Math.min(1, value)));
        },
        update(dt: number): void {
            timeUniform.value += dt;
            brightness.value += (targetBrightness - brightness.value) * (1 - Math.exp(-3 * dt));
        },
    };
}
