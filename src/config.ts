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
        /** Speed convergence rate (1/s); lower values make starts/stops softer. */
        acceleration: number;
        /** How fast the figure turns toward a new travel direction (1/s). */
        turnRate: number;
        /** Distance under which a walk snaps to its destination. */
        arriveEpsilon: number;
        /** Maximum corner-cutting radius, in tiles. */
        cornerRadius: number;
        /** Walk-cycle phase advance per world unit travelled. */
        stridePhasePerUnit: number;
        /** Vertical bob during a walk, in world units. */
        bobAmplitude: number;
        /** Side-to-side roll during a walk, in radians. */
        walkRoll: number;
        /** Arm swing during a walk, in radians. */
        armSwing: number;
        /** Leg swing during a walk, in radians. */
        legSwing: number;
        /** Idle breathing bob, in world units. */
        idleBob: number;
        /** Idle sway, in radians. */
        idleSway: number;
        /** Figure origin height above the tile slab. */
        groundOffset: number;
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
        /** Max X/Z distance the camera focus may pan from origin. */
        panLimit: number;
        /** Keyboard pan speed in world units per second. */
        panKeySpeed: number;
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
        /** Finale-card baby portrait rotation in degrees (whole body). */
        babyRotationDeg: { x: number; y: number; z: number };
        /** Warm point light over the manger baby (ramps from 0 up to intensity). */
        mangerGlow: {
            intensity: number;
        };
    };
    audio: {
        /** Master gain for the synthesized cues (0 = silent). */
        volume: number;
    };
    vfx: {
        snow: {
            count: number;
            compactCount: number;
            /** Side length of the square the flakes wrap within, in world units. */
            area: number;
            height: number;
            fallSpeed: number;
            drift: number;
            minSize: number;
            maxSize: number;
            color: string;
            opacity: number;
        };
        motes: {
            capacity: number;
            /** New motes per second, per lit torch. */
            spawnRate: number;
            life: number;
            riseSpeed: number;
            size: number;
            color: string;
        };
        flame: {
            baseY: number;
            height: number;
            radius: number;
            coreColor: string;
            edgeColor: string;
            intensity: number;
            flickerSpeed: number;
            wobble: number;
        };
        lampLight: {
            color: string;
            /** Peak intensity once the fade-in completes. */
            intensity: number;
            /** World-unit reach (0 = infinite). 2.6 reaches adjacent-tile tangents. */
            distance: number;
            /** Physically-based-ish falloff (2 is standard). */
            decay: number;
            /** Height above tile origin (near the half-size flame). */
            height: number;
            /** Seconds to fade in when a lamp lights. */
            fadeIn: number;
        };
        sky: {
            radius: number;
            topColor: string;
            bottomColor: string;
            starColor: string;
            starCount: number;
            starSize: number;
            starBrightness: number;
        };
        bloom: {
            threshold: number;
            strength: number;
            radius: number;
            exposure: number;
        };
    };
    performance: {
        maxPixelRatio: number;
        compactPixelRatio: number;
        compactShadowMapSize: number;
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
        acceleration: 9,
        turnRate: 14,
        arriveEpsilon: 0.03,
        cornerRadius: 0.22,
        stridePhasePerUnit: 5.5,
        bobAmplitude: 0.02,
        walkRoll: 0.035,
        armSwing: 0.55,
        legSwing: 0.5,
        idleBob: 0.004,
        idleSway: 0.03,
        groundOffset: 0.02,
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
        panLimit: 8.5,
        panKeySpeed: 6,
        initialZoomByViewport: [
            { maxViewport: 480, zoom: 2.15 },
            { maxViewport: 720, zoom: 2.08 },
            { maxViewport: 1100, zoom: 2 },
            { maxViewport: Number.POSITIVE_INFINITY, zoom: 1.94 },
        ],
    },
    lighting: {
        ambientColor: '#b8c8e0',
        ambientIntensity: 0.6,
        moonColor: '#d2d6ff',
        moonIntensity: 0.25,
        moonPosition: [-7, 13, 6],
        shadowExtent: 9,
        shadowMapSize: 1024,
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
        babyRotationDeg: { x: 0, y: 0, z: 0 },
        mangerGlow: {
            intensity: 0.3,
        },
    },
    audio: {
        volume: 0.55,
    },
    vfx: {
        snow: {
            count: 1400,
            compactCount: 650,
            area: 20,
            height: 8,
            fallSpeed: 0.55,
            drift: 0.22,
            minSize: 0.018,
            maxSize: 0.042,
            color: '#c6d5ec',
            opacity: 0.72,
        },
        motes: {
            capacity: 160,
            spawnRate: 5,
            life: 2.8,
            riseSpeed: 0.38,
            size: 0.048,
            color: '#ffb45e',
        },
        flame: {
            baseY: 0.76,
            height: 0.18,
            radius: 0.065,
            coreColor: '#ffd37a',
            edgeColor: '#ff5a18',
            intensity: 1.5,
            flickerSpeed: 7,
            wobble: 0.014,
        },
        lampLight: {
            color: '#ffb86a',
            intensity: 1.4,
            distance: 2.6,
            decay: 2,
            height: 0.48,
            fadeIn: 0.45,
        },
        sky: {
            radius: 90,
            topColor: '#050b1b',
            bottomColor: '#1b2b47',
            starColor: '#dce7ff',
            starCount: 260,
            starSize: 0.055,
            starBrightness: 0.7,
        },
        bloom: {
            threshold: 0.5,
            strength: 1.2,
            radius: 0.35,
            exposure: 1.05,
        },
    },
    performance: {
        // WebGPU postprocessing (MRT + bloom) allocates several full-res targets;
        // keep DPR conservative to avoid VK_ERROR_OUT_OF_DEVICE_MEMORY on iGPUs.
        maxPixelRatio: 1.25,
        compactPixelRatio: 1,
        compactShadowMapSize: 1024,
    },
    visual: {
        background: '#0b1220',
    },
};
