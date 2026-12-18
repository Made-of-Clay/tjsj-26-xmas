import {
    BufferGeometry,
    Group,
    Material,
    Mesh,
    MeshBasicMaterial,
    PlaneGeometry,
    RingGeometry,
} from 'three';
import { config } from '../config';
import type { Vec2 } from '../world/types';

interface Marker {
    group: Group;
    ring: MeshBasicMaterial;
    tint: MeshBasicMaterial;
}

function makeMarker(color: string, ringOpacity: number, tintOpacity: number): Marker {
    const ring = new MeshBasicMaterial({
        color,
        transparent: true,
        opacity: ringOpacity,
        depthWrite: false,
        toneMapped: false,
    });
    const tint = new MeshBasicMaterial({
        color,
        transparent: true,
        opacity: tintOpacity,
        depthWrite: false,
        toneMapped: false,
    });

    const group = new Group();
    const fill = new Mesh(new PlaneGeometry(0.84, 0.84), tint);
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.001;
    fill.renderOrder = 4;

    const outline = new Mesh(new RingGeometry(0.33, 0.44, 32), ring);
    outline.rotation.x = -Math.PI / 2;
    outline.position.y = 0.002;
    outline.renderOrder = 5;

    group.add(fill, outline);
    group.visible = false;
    return { group, ring, tint };
}

function disposeObject(root: Group): void {
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    root.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        geometries.add(object.geometry);
        const material = object.material;
        if (Array.isArray(material)) {
            for (const entry of material) materials.add(entry);
        } else {
            materials.add(material);
        }
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
}

/** Soft ring + tint on the hovered tile, plus a fading flash for taps. */
export class TileHighlight {
    readonly root = new Group();
    #hover: Marker;
    #flash: Marker;
    #selection: Marker;
    #standGroup = new Group();
    #standMarkers: Marker[] = [];
    #flashStarted = 0;

    constructor() {
        this.#hover = makeMarker('#ffe9c4', 0.55, 0.1);
        this.#flash = makeMarker('#ffd08a', 0.85, 0.18);
        this.#selection = makeMarker('#9fe7ff', 0.9, 0.16);
        this.#hover.group.name = 'tile-highlight-hover';
        this.#flash.group.name = 'tile-highlight-flash';
        this.#selection.group.name = 'tile-highlight-selection';
        this.#standGroup.name = 'tile-highlight-stands';
        this.root.name = 'tile-highlight';
        this.root.add(
            this.#hover.group,
            this.#flash.group,
            this.#selection.group,
            this.#standGroup,
        );
    }

    setHover(spot: Vec2 | null): void {
        if (!spot) {
            this.#hover.group.visible = false;
            return;
        }
        this.#hover.group.position.set(spot.x, 0.05, spot.z);
        this.#hover.group.visible = true;
    }

    flash(spot: Vec2): void {
        this.#flash.group.position.set(spot.x, 0.052, spot.z);
        this.#flash.group.visible = true;
        this.#flash.ring.opacity = 0.85;
        this.#flash.tint.opacity = 0.18;
        this.#flashStarted = performance.now();
    }

    /** Highlight the selected object's tile and its valid stand spots. */
    setSelection(target: Vec2 | null, standSpots: Vec2[]): void {
        if (!target) {
            this.#selection.group.visible = false;
            this.#clearStandMarkers();
            return;
        }
        this.#selection.group.position.set(target.x, 0.048, target.z);
        this.#selection.group.visible = true;

        this.#clearStandMarkers();
        for (const spot of standSpots) {
            const marker = makeMarker('#b8ffd0', 0.65, 0.1);
            marker.group.position.set(spot.x, 0.046, spot.z);
            marker.group.visible = true;
            this.#standGroup.add(marker.group);
            this.#standMarkers.push(marker);
        }
    }

    #clearStandMarkers(): void {
        for (const marker of this.#standMarkers) {
            this.#standGroup.remove(marker.group);
            disposeObject(marker.group);
        }
        this.#standMarkers = [];
    }

    update(now: number): void {
        if (!this.#flash.group.visible) return;
        const progress = Math.min(1, (now - this.#flashStarted) / config.input.tapFlashMs);
        const fade = 1 - progress;
        this.#flash.ring.opacity = 0.85 * fade;
        this.#flash.tint.opacity = 0.18 * fade;
        if (progress >= 1) this.#flash.group.visible = false;
    }

    dispose(): void {
        this.#clearStandMarkers();
        disposeObject(this.root);
    }
}
