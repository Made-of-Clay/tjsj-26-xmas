import type { TileType } from './world/types';

export interface GameConfig {
    /** Fixed by default. Change here or use the dev GUI reroll. */
    seed: number;
    world: {
        size: number;
        tileSize: number;
    };
    wfc: {
        maxBacktracks: number;
        /**
         * Relative weight per tile type during free collapse.
         * Roads, gate and stable are placed by the road network before WFC
         * runs, so they stay at 0 and never appear in free cells.
         */
        weights: Record<TileType, number>;
    };
    road: {
        minGateToStableDistance: number;
        maxTrunkLength: number;
        branchAttempts: number;
        maxBranchLength: number;
        maxCommittedCells: number;
    };
    movement: {
        /** World units per second on the road. */
        speed: number;
        /** Multiplier applied to off-road / deep snow walking. */
        snowSpeedFactor: number;
    };
    path: {
        roadCost: number;
        snowCost: number;
    };
    camera: {
        minZoom: number;
        maxZoom: number;
        /** Exponential wheel/trackpad zoom rate. */
        wheelZoomSpeed: number;
        /** World units spanned by the smaller viewport dimension at zoom 1. */
        baseViewSpan: number;
        /** Fixed isometric view direction. */
        elevationDeg: number;
        azimuthDeg: number;
        distance: number;
        near: number;
        far: number;
        /**
         * Initial zoom by the smaller viewport dimension (CSS px).
         * The first entry whose maxViewport covers it wins; larger screens
         * therefore start with a wider view than phones.
         */
        initialZoomByViewport: Array<{ maxViewport: number; zoom: number }>;
    };
    lighting: {
        ambientColor: string;
        ambientIntensity: number;
        moonColor: string;
        moonIntensity: number;
        /** Direction the moonlight comes from, aimed at the town centre. */
        moonPosition: [number, number, number];
        /** Half-size of the square shadow-camera frustum, in world units. */
        shadowExtent: number;
        shadowMapSize: number;
    };
    input: {
        /** Pointer travel (CSS px) still treated as a tap. */
        tapSlopPx: number;
        /** Maximum press duration (ms) still treated as a tap. */
        tapMaxMs: number;
        /** How long the tap highlight lingers after a tap. */
        tapFlashMs: number;
    };
    tasks: {
        snowPiles: number;
        brambles: number;
        lamps: number;
    };
    sheep: {
        enabled: boolean;
        count: number;
    };
    finale: {
        walkSpeed: number;
    };
    visual: {
        background: string;
    };
}

export const config: GameConfig = {
    seed: 20261228,
    world: {
        size: 11,
        tileSize: 1,
    },
    wfc: {
        maxBacktracks: 2000,
        weights: {
            field: 50,
            house: 55,
            'road-straight': 0,
            'road-corner': 0,
            'road-t': 0,
            'road-cross': 0,
            stable: 0,
            gate: 0,
        },
    },
    road: {
        minGateToStableDistance: 11,
        maxTrunkLength: 26,
        branchAttempts: 26,
        maxBranchLength: 4,
        maxCommittedCells: 36,
    },
    movement: {
        speed: 2.2,
        snowSpeedFactor: 0.55,
    },
    path: {
        roadCost: 1,
        snowCost: 3,
    },
    camera: {
        minZoom: 0.7,
        maxZoom: 2.6,
        wheelZoomSpeed: 0.0015,
        baseViewSpan: 11.6,
        elevationDeg: 35.264,
        azimuthDeg: 45,
        distance: 40,
        near: 0.1,
        far: 200,
        initialZoomByViewport: [
            { maxViewport: 480, zoom: 1.15 },
            { maxViewport: 720, zoom: 1.08 },
            { maxViewport: 1100, zoom: 1 },
            { maxViewport: Number.POSITIVE_INFINITY, zoom: 0.94 },
        ],
    },
    lighting: {
        ambientColor: '#b8c8e0',
        ambientIntensity: 0.6,
        moonColor: '#f2f6ff',
        moonIntensity: 1.6,
        moonPosition: [-7, 13, 6],
        shadowExtent: 9,
        shadowMapSize: 2048,
    },
    input: {
        tapSlopPx: 10,
        tapMaxMs: 650,
        tapFlashMs: 420,
    },
    tasks: {
        snowPiles: 10,
        brambles: 8,
        lamps: 8,
    },
    sheep: {
        enabled: false,
        count: 6,
    },
    finale: {
        walkSpeed: 1.4,
    },
    visual: {
        background: '#0b1220',
    },
};
