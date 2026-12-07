import { BufferAttribute, BufferGeometry, Color } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hashCell } from '../world/rng';

/**
 * Paint every vertex of a geometry with one colour.
 * `jitter` (0..1) adds deterministic per-vertex brightness noise so flat-shaded
 * low-poly parts read as hand-painted rather than plastic.
 */
export function colorize(
    geometry: BufferGeometry,
    hex: string,
    jitter = 0,
    salt = 0,
): BufferGeometry {
    const color = new Color(hex);
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
        const noise = jitter === 0 ? 1 : 1 + (hashCell(i, salt, 17) - 0.5) * jitter;
        colors[i * 3] = color.r * noise;
        colors[i * 3 + 1] = color.g * noise;
        colors[i * 3 + 2] = color.b * noise;
    }

    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    return geometry;
}

/** Merge vertex-coloured parts, de-indexing first so attributes line up. */
export function mergeParts(parts: BufferGeometry[]): BufferGeometry {
    const normalised = parts.map((part) => {
        if (!part.index) return part;
        const flat = part.toNonIndexed();
        part.dispose();
        return flat;
    });
    const merged = mergeGeometries(normalised, false);
    for (const part of normalised) part.dispose();
    return merged ?? new BufferGeometry();
}
