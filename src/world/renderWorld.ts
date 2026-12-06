import {
    BufferGeometry,
    Group,
    InstancedMesh,
    Material,
    Mesh,
    MeshLambertMaterial,
    Object3D,
    PlaneGeometry,
} from 'three';
import { cellToWorld } from './grid';
import { hashCell } from './rng';
import { buildTileGeometry, makeMoundGeometry, makePineGeometry } from './tileGeometry';
import type { WorldGrid } from './types';

interface Placement {
    x: number;
    z: number;
    yaw: number;
    scale: number;
}

function addInstances(
    group: Group,
    geometry: BufferGeometry,
    material: Material,
    placements: Placement[],
): void {
    if (placements.length === 0) {
        geometry.dispose();
        return;
    }

    const mesh = new InstancedMesh(geometry, material, placements.length);
    const dummy = new Object3D();

    placements.forEach((placement, index) => {
        dummy.position.set(placement.x, 0, placement.z);
        dummy.rotation.set(0, placement.yaw, 0);
        dummy.scale.setScalar(placement.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
    });

    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
}

function collectProps(world: WorldGrid): { pines: Placement[]; mounds: Placement[] } {
    const pines: Placement[] = [];
    const mounds: Placement[] = [];
    const salt = world.seed + 991;

    for (const cell of world.cells) {
        if (cell.tile !== 'field') continue;
        const roll = hashCell(cell.x, cell.z, salt);
        if (roll > 0.34) continue;

        const centre = cellToWorld(world, cell);
        const placement: Placement = {
            x: centre.x + (hashCell(cell.x, cell.z, 3) - 0.5) * 0.48,
            z: centre.z + (hashCell(cell.x, cell.z, 4) - 0.5) * 0.48,
            yaw: hashCell(cell.x, cell.z, 5) * Math.PI * 2,
            scale: 0.8 + hashCell(cell.x, cell.z, 6) * 0.45,
        };

        if (roll < 0.18) pines.push(placement);
        else mounds.push(placement);
    }

    return { pines, mounds };
}

export function renderWorld(world: WorldGrid): Group {
    const group = new Group();
    group.name = 'world';

    const tileMaterial = new MeshLambertMaterial({ vertexColors: true });
    const propMaterial = new MeshLambertMaterial({ vertexColors: true });
    const geometryCache = new Map<string, BufferGeometry>();

    for (const cell of world.cells) {
        const shade = Math.floor(hashCell(cell.x, cell.z, world.seed) * 3);
        const key = `${cell.tile}|${cell.roads}|${cell.buildings}|${cell.rotation}|${shade}`;
        let geometry = geometryCache.get(key);
        if (!geometry) {
            geometry = buildTileGeometry(cell, shade);
            geometryCache.set(key, geometry);
        }

        const mesh = new Mesh(geometry, tileMaterial);
        const position = cellToWorld(world, cell);
        mesh.position.set(position.x, 0, position.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.cell = { x: cell.x, z: cell.z };
        group.add(mesh);
    }

    const ground = new Mesh(
        new PlaneGeometry(world.size * 4, world.size * 4),
        new MeshLambertMaterial({ color: '#151f31' }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.125;
    ground.receiveShadow = true;
    ground.name = 'ground';
    group.add(ground);

    const { pines, mounds } = collectProps(world);
    addInstances(group, makePineGeometry(), propMaterial, pines);
    addInstances(group, makeMoundGeometry(), propMaterial, mounds);

    return group;
}

export function disposeWorldGroup(group: Object3D): void {
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();

    group.traverse((object) => {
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
