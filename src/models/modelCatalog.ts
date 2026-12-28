import { dirBit } from '../world/types';
import {
    buildFigureModel,
    buildPropModel,
    buildTaskModel,
    buildTileModel,
    makeTaskGeometries,
    type ModelBuildResult,
    type TaskGeometries,
} from './modelFactories';

export interface ModelCatalogEntry {
    name: string;
    build: () => ModelBuildResult;
}

/** Shared by preview task entries so their geometry is built once. */
const taskGeometries: TaskGeometries = makeTaskGeometries();

export const MODEL_CATALOG: ModelCatalogEntry[] = [
    {
        name: 'House',
        build: () => buildTileModel({ name: 'House', tile: 'house', roads: dirBit(2) }),
    },
    {
        name: 'Stable',
        build: () => buildTileModel({ name: 'Stable', tile: 'stable', roads: dirBit(2) }),
    },
    {
        name: 'Gate',
        build: () => buildTileModel({ name: 'Gate', tile: 'gate', roads: dirBit(0) }),
    },
    {
        name: 'Road (straight)',
        build: () =>
            buildTileModel({
                name: 'Road (straight)',
                tile: 'road-straight',
                roads: dirBit(0) | dirBit(2),
            }),
    },
    {
        name: 'Road (corner)',
        build: () =>
            buildTileModel({
                name: 'Road (corner)',
                tile: 'road-corner',
                roads: dirBit(0) | dirBit(1),
            }),
    },
    {
        name: 'Road (T)',
        build: () =>
            buildTileModel({
                name: 'Road (T)',
                tile: 'road-t',
                roads: dirBit(0) | dirBit(1) | dirBit(2),
            }),
    },
    {
        name: 'Road (cross)',
        build: () =>
            buildTileModel({
                name: 'Road (cross)',
                tile: 'road-cross',
                roads: dirBit(0) | dirBit(1) | dirBit(2) | dirBit(3),
            }),
    },
    {
        name: 'Field (snow)',
        build: () => buildTileModel({ name: 'Field (snow)', tile: 'field', roads: 0 }),
    },
    { name: 'Pine', build: () => buildPropModel('pine') },
    { name: 'Snow mound', build: () => buildPropModel('mound') },
    {
        name: 'Snow Pile (task)',
        build: () => buildTaskModel({ kind: 'snow', geometries: taskGeometries }).group,
    },
    {
        name: 'Brambles (task)',
        build: () => buildTaskModel({ kind: 'bramble', geometries: taskGeometries }).group,
    },
    {
        name: 'Torch (task)',
        build: () => buildTaskModel({ kind: 'torch', geometries: taskGeometries }).group,
    },
    {
        name: 'Player (toy placeholder)',
        build: () => buildFigureModel('player-toy'),
    },
    { name: 'Player (avatar)', build: () => buildFigureModel('player-avatar') },
    { name: 'Mary', build: () => buildFigureModel('mary') },
    { name: 'Joseph', build: () => buildFigureModel('joseph') },
    { name: 'Donkey', build: () => buildFigureModel('donkey') },
    { name: 'Mary + donkey (GLB)', build: () => buildFigureModel('mary-donkey') },
    { name: 'Joseph (GLB)', build: () => buildFigureModel('joseph-glb') },
    { name: 'Baby Jesus', build: () => buildFigureModel('baby') },
];
