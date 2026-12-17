import { vec3 } from 'three/tsl';

/**
 * The bloom pass reads the emissive MRT attachment. Materials that don't set an
 * emissive value leave that shader variable undefined, which shows up as ghost
 * glow on transparent sprites. Explicitly write black for bloom-free materials.
 */
export function disableBloom(material: object): void {
    (material as { emissiveNode: unknown }).emissiveNode = vec3(0);
}
