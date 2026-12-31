import {
    BufferGeometry,
    Group,
    InstancedMesh,
    Material,
    Mesh,
    MeshLambertMaterial,
    Object3D,
} from 'three';
import { cellToWorld } from './grid';
import { hashCell } from './rng';
import { makePropGeometry } from '../models/modelFactories';
import { buildBuildingGeometries, type BuildingGeometries } from './buildingGeometry';
import { createBuildingMaterial } from './buildingTextures';
import { buildTileGeometry, makeStarGeometry } from './tileGeometry';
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

function collectProps(world: WorldGrid): { pines: Placement[] } {
    const pines: Placement[] = [];
    const salt = world.seed + 991;

    for (const cell of world.cells) {
        if (cell.tile !== 'field') continue;
        const roll = hashCell(cell.x, cell.z, salt);
        // Only pines. Decorative snow mounds were removed (confused with clearable snow piles).
        if (roll >= 0.24) continue;

        const centre = cellToWorld(world, cell);
        pines.push({
            x: centre.x + (hashCell(cell.x, cell.z, 3) - 0.5) * 0.48,
            z: centre.z + (hashCell(cell.x, cell.z, 4) - 0.5) * 0.48,
            yaw: hashCell(cell.x, cell.z, 5) * Math.PI * 2,
            scale: 0.8 + hashCell(cell.x, cell.z, 6) * 0.45,
        });
    }

    return { pines };
}

export function renderWorld(world: WorldGrid): Group {
    const group = new Group();
    group.name = 'world';

    const tileMaterial = new MeshLambertMaterial({ vertexColors: true });
    const buildingMaterial = createBuildingMaterial();
    const propMaterial = new MeshLambertMaterial({ vertexColors: true });
    const geometryCache = new Map<string, BufferGeometry>();
    const buildingCache = new Map<string, BuildingGeometries>();

    for (const cell of world.cells) {
        const shade = Math.floor(hashCell(cell.x, cell.z, world.seed) * 3);
        const key = `${cell.tile}|${cell.roads}|${cell.buildings}|${cell.rotation}|${shade}`;
        let geometry = geometryCache.get(key);
        if (!geometry) {
            geometry = buildTileGeometry({ tile: cell.tile, roads: cell.roads }, shade);
            geometryCache.set(key, geometry);
        }

        const mesh = new Mesh(geometry, tileMaterial);
        const position = cellToWorld(world, cell);
        mesh.position.set(position.x, 0, position.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.cell = { x: cell.x, z: cell.z };
        mesh.userData.pickable = true;

        if (cell.tile === 'house' || cell.tile === 'stable') {
            // Textured building on a simple mesh, keyed by variant (not shade).
            const buildingKey = `${cell.tile}|${cell.roads}|${cell.buildings}|${cell.rotation}`;
            let building = buildingCache.get(buildingKey);
            if (!building) {
                building =
                    buildBuildingGeometries({
                        tile: cell.tile,
                        roads: cell.roads,
                        buildings: cell.buildings,
                        rotation: cell.rotation,
                    }) ?? undefined;
                if (building) buildingCache.set(buildingKey, building);
            }
            if (building) {
                const buildingMesh = new Mesh(building.building, buildingMaterial);
                buildingMesh.castShadow = true;
                buildingMesh.receiveShadow = true;
                if (building.windows) {
                    buildingMesh.add(new Mesh(building.windows, buildingMaterial));
                }
                mesh.add(buildingMesh);
            }

            // A real star above the stable (not the tile's cube). Emissive so the
            // finale can "illuminate" it by ramping intensity.
            if (cell.tile === 'stable') {
                const starMaterial = new MeshLambertMaterial({
                    color: '#ffe0a0',
                    emissive: '#ffe0a0',
                    emissiveIntensity: 0,
                });
                const star = new Mesh(makeStarGeometry(0.105, 0.028), starMaterial);
                star.name = 'stable-star';
                star.position.set(0, 0.99, 0);
                mesh.add(star);
            }
        }

        group.add(mesh);
    }

    const { pines } = collectProps(world);
    addInstances(group, makePropGeometry('pine'), propMaterial, pines);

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
