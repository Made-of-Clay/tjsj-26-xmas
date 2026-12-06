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
        zoomSpeed: number;
        compactBreakpoint: number;
        compactInitialZoom: number;
        defaultInitialZoom: number;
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
    seed: 20261224,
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
        minGateToStableDistance: 6,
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
        minZoom: 0.6,
        maxZoom: 2.5,
        zoomSpeed: 0.0015,
        compactBreakpoint: 720,
        compactInitialZoom: 0.8,
        defaultInitialZoom: 1,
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
