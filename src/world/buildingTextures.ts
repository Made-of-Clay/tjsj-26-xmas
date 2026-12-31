import { CanvasTexture, MeshLambertMaterial, SRGBColorSpace } from 'three';

/**
 * Procedural canvas textures for building tiles. The camera is a distant fixed
 * isometric view, so the meshes stay primitive and facade detail (stone
 * courses, half-timbering, shutters, glowing windows) is painted into one
 * small atlas — styled after `src/models/concepts/village-orthographic.jpeg`.
 */

/** Canvas-space region of the atlas, in pixels (y grows downward). */
export interface AtlasRegion {
    x: number;
    y: number;
    w: number;
    h: number;
}

/** Regions inside the 512×512 atlas; every gap is ≥16 px (2×8 px edge pads). */
export const BUILDING_REGIONS = {
    /** Ashlar masonry for ground floors and chimneys (drawn at ~1.05 wu²). */
    stone: { x: 0, y: 0, w: 256, h: 256 },
    /** Cream plaster strip with dark timber framing (drawn to fit each wall). */
    plaster: { x: 272, y: 0, w: 240, h: 72 },
    /** Planked wood for doors. */
    wood: { x: 272, y: 96, w: 120, h: 152 },
    /** Wood shingles for roof slopes (mostly hidden under snow). */
    roof: { x: 272, y: 272, w: 240, h: 120 },
    /** Snow blanket. */
    snow: { x: 0, y: 272, w: 128, h: 128 },
    /** Shuttered window with a warm pane; the pane area also drives emissive. */
    window: { x: 144, y: 272, w: 104, h: 104 },
    /** Horizontal weathered planks for stable walls; gaps glow via emissive. */
    planks: { x: 408, y: 96, w: 104, h: 160 },
    /** Golden straw: stable floor, bedding, piles and eave tufts. */
    hay: { x: 0, y: 416, w: 128, h: 96 },
    /** Plain structural timber (posts, lintel, truss, rafter tails). */
    beam: { x: 272, y: 408, w: 120, h: 96 },
    /** Hanging lantern; the glass area drives emissive. */
    lantern: { x: 144, y: 400, w: 96, h: 96 },
} satisfies Record<string, AtlasRegion>;

const ATLAS_PX = 512;

/** Small deterministic RNG so the painted stones are stable across loads. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function drawStone(ctx: CanvasRenderingContext2D, region: AtlasRegion): void {
    const { x, y, w, h } = region;
    const rand = mulberry32(7);
    const palette = ['#9a8f82', '#8f8578', '#a79a8a', '#7f766c', '#b1a596'];
    // Mortar bed, then staggered courses of squarish stones.
    ctx.fillStyle = '#6f665d';
    ctx.fillRect(x, y, w, h);
    const rows = 6;
    const rowH = h / rows;
    for (let row = 0; row < rows; row++) {
        let sx = x - (row % 2) * 26 + rand() * 10;
        while (sx < x + w) {
            const sw = 46 + rand() * 50;
            ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
            ctx.fillRect(sx + 2, y + row * rowH + 2, sw - 4, rowH - 4);
            ctx.fillStyle = 'rgba(255,255,255,0.14)';
            ctx.fillRect(sx + 2, y + row * rowH + 2, sw - 4, 3);
            ctx.fillStyle = 'rgba(20,16,12,0.20)';
            ctx.fillRect(sx + 2, y + row * rowH + rowH - 5, sw - 4, 3);
            sx += sw;
        }
    }
    for (let i = 0; i < 90; i++) {
        ctx.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.10)';
        ctx.fillRect(x + rand() * w, y + rand() * h, 2.5, 2.5);
    }
}

function drawPlaster(ctx: CanvasRenderingContext2D, region: AtlasRegion): void {
    const { x, y, w, h } = region;
    const rand = mulberry32(11);
    ctx.fillStyle = '#f0e2c6';
    ctx.fillRect(x, y, w, h);
    for (let i = 0; i < 60; i++) {
        ctx.fillStyle = rand() < 0.5 ? 'rgba(120,90,50,0.05)' : 'rgba(255,255,255,0.06)';
        ctx.fillRect(x + rand() * w, y + rand() * h, 6 + rand() * 22, 4 + rand() * 14);
    }
    // Dark timber: eaves/floor beams, corner + mid posts, rising braces.
    const beam = '#6b4a2f';
    ctx.fillStyle = beam;
    ctx.fillRect(x, y, w, 6);
    ctx.fillRect(x, y + h - 6, w, 6);
    for (const fraction of [0.035, 0.5, 0.965]) {
        ctx.fillRect(x + fraction * w - 6, y, 12, h);
    }
    ctx.strokeStyle = beam;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 0.06 * w, y + h - 5);
    ctx.lineTo(x + 0.46 * w, y + 5);
    ctx.moveTo(x + 0.54 * w, y + h - 5);
    ctx.lineTo(x + 0.94 * w, y + 5);
    ctx.stroke();
}

function drawWood(ctx: CanvasRenderingContext2D, region: AtlasRegion): void {
    const { x, y, w, h } = region;
    const rand = mulberry32(13);
    ctx.fillStyle = '#7a5636';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#5b3f27';
    for (let px = 0; px <= w; px += 21) ctx.fillRect(x + px - 1, y, 3, h);
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    for (let i = 0; i < 24; i++) ctx.fillRect(x + rand() * w, y + rand() * h, 2, 8 + rand() * 30);
    // Iron hinge bands and a round handle.
    ctx.fillStyle = '#4a453f';
    ctx.fillRect(x, y + h * 0.22, w, 9);
    ctx.fillRect(x, y + h * 0.7, w, 9);
    ctx.fillStyle = '#2e2a26';
    ctx.beginPath();
    ctx.arc(x + w * 0.62, y + h * 0.52, 6, 0, Math.PI * 2);
    ctx.fill();
}

function drawRoof(ctx: CanvasRenderingContext2D, region: AtlasRegion): void {
    const { x, y, w, h } = region;
    const rand = mulberry32(17);
    ctx.fillStyle = '#5a3f2e';
    ctx.fillRect(x, y, w, h);
    const palette = ['#6b4a34', '#5a3d2c', '#74523a', '#65452f'];
    const rows = 5;
    const rowH = h / rows;
    for (let row = 0; row < rows; row++) {
        let sx = x - (row % 2) * 18;
        while (sx < x + w) {
            const sw = 36 + rand() * 14;
            ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
            ctx.fillRect(sx, y + row * rowH, sw - 2, rowH - 2);
            sx += sw;
        }
    }
}

function drawSnow(ctx: CanvasRenderingContext2D, region: AtlasRegion): void {
    const { x, y, w, h } = region;
    const rand = mulberry32(23);
    ctx.fillStyle = '#eef4ff';
    ctx.fillRect(x, y, w, h);
    for (let i = 0; i < 26; i++) {
        ctx.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(190,206,232,0.35)';
        ctx.beginPath();
        ctx.ellipse(
            x + rand() * w,
            y + rand() * h,
            8 + rand() * 26,
            6 + rand() * 16,
            rand() * Math.PI,
            0,
            Math.PI * 2,
        );
        ctx.fill();
    }
}

function drawWindow(ctx: CanvasRenderingContext2D, region: AtlasRegion): void {
    const { x, y, w, h } = region;
    // Frame backdrop, shuttered sides, warm pane, mullions, snowy sill.
    ctx.fillStyle = '#5a3a24';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#8a613c';
    ctx.fillRect(x + 5, y + 6, 24, h - 12);
    ctx.fillRect(x + w - 29, y + 6, 24, h - 12);
    ctx.fillStyle = '#6b4a2f';
    for (const sx of [x + 5, x + w - 29]) {
        for (let line = 0; line < 3; line++) ctx.fillRect(sx + 5 + line * 7, y + 6, 2, h - 12);
    }
    const gradient = ctx.createRadialGradient(x + w / 2, y + h / 2, 4, x + w / 2, y + h / 2, 46);
    gradient.addColorStop(0, '#ffe6ad');
    gradient.addColorStop(0.6, '#fcb95e');
    gradient.addColorStop(1, '#e88a34');
    ctx.fillStyle = gradient;
    ctx.fillRect(x + 33, y + 6, w - 66, h - 12);
    ctx.fillStyle = '#4a3527';
    ctx.fillRect(x + w / 2 - 2, y + 6, 4, h - 12);
    ctx.fillRect(x + 33, y + h / 2 - 2, w - 66, 4);
    ctx.fillStyle = '#eef4ff';
    ctx.fillRect(x + 2, y + h - 9, w - 4, 7);
}

type RegionDrawer = (ctx: CanvasRenderingContext2D, region: AtlasRegion) => void;

const REGION_DRAWERS: Record<keyof typeof BUILDING_REGIONS, RegionDrawer> = {
    stone: drawStone,
    plaster: drawPlaster,
    wood: drawWood,
    roof: drawRoof,
    snow: drawSnow,
    window: drawWindow,
    planks: drawPlanks,
    hay: drawHay,
    beam: drawBeam,
    lantern: drawLantern,
};

/** Stretches each border row/column outward; mip sampling then stays in-region. */
function padRegionEdges(ctx: CanvasRenderingContext2D, region: AtlasRegion): void {
    const pad = 8;
    const { x, y, w, h } = region;
    ctx.drawImage(ctx.canvas, x, y, w, 1, x, y - pad, w, pad);
    ctx.drawImage(ctx.canvas, x, y + h - 1, w, 1, x, y + h, w, pad);
    ctx.drawImage(ctx.canvas, x, y, 1, h, x - pad, y, pad, h);
    ctx.drawImage(ctx.canvas, x + w - 1, y, 1, h, x + w, y, pad, h);
    ctx.drawImage(ctx.canvas, x, y, 1, 1, x - pad, y - pad, pad, pad);
    ctx.drawImage(ctx.canvas, x + w - 1, y, 1, 1, x + w, y - pad, pad, pad);
    ctx.drawImage(ctx.canvas, x, y + h - 1, 1, 1, x - pad, y + h, pad, pad);
    ctx.drawImage(ctx.canvas, x + w - 1, y + h - 1, 1, 1, x + w, y + h, pad, pad);
}

function drawPlanks(ctx: CanvasRenderingContext2D, region: AtlasRegion): void {
    const { x, y, w, h } = region;
    const rand = mulberry32(29);
    const palette = ['#7a5636', '#6f4d30', '#835d3a', '#755134'];
    const rows = 7;
    const rowH = h / rows;
    for (let row = 0; row < rows; row++) {
        ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
        ctx.fillRect(x, y + row * rowH, w, rowH - 3);
        // Weathered plank ends, staggered per row.
        const offset = (row % 2) * 24 + rand() * 10;
        ctx.fillStyle = 'rgba(30,20,14,0.35)';
        for (let px = x + offset; px < x + w; px += 46)
            ctx.fillRect(px, y + row * rowH, 2, rowH - 3);
        // Grain streaks.
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        for (let i = 0; i < 6; i++) {
            ctx.fillRect(x + rand() * w, y + row * rowH + 2, 2 + rand() * 20, 2);
        }
        // Dark gap between planks (interior lantern light glows through it).
        ctx.fillStyle = '#2e211a';
        ctx.fillRect(x, y + row * rowH + rowH - 3, w, 3);
    }
}

function drawHay(ctx: CanvasRenderingContext2D, region: AtlasRegion): void {
    const { x, y, w, h } = region;
    const rand = mulberry32(31);
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(x, y, w, h);
    for (let i = 0; i < 240; i++) {
        const tone = rand();
        ctx.fillStyle =
            tone < 0.4
                ? 'rgba(240,200,110,0.5)'
                : tone < 0.8
                  ? 'rgba(170,120,40,0.4)'
                  : 'rgba(245,225,160,0.6)';
        // Short straw strands with a few random angles.
        ctx.save();
        ctx.translate(x + rand() * w, y + rand() * h);
        ctx.rotate((rand() - 0.5) * 1.6);
        ctx.fillRect(-4 - rand() * 5, -1, 8 + rand() * 10, 1.8);
        ctx.restore();
    }
}

function drawBeam(ctx: CanvasRenderingContext2D, region: AtlasRegion): void {
    const { x, y, w, h } = region;
    const rand = mulberry32(37);
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let i = 0; i < 26; i++) {
        ctx.fillRect(x + rand() * w, y + rand() * h, 2.5, 10 + rand() * 26);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 14; i++) {
        ctx.fillRect(x + rand() * w, y + rand() * h, 2.5, 8 + rand() * 20);
    }
}

function drawLantern(ctx: CanvasRenderingContext2D, region: AtlasRegion): void {
    const { x, y, w, h } = region;
    // Dark iron frame around a warm glass core.
    ctx.fillStyle = '#3a3128';
    ctx.fillRect(x, y, w, h);
    const gradient = ctx.createRadialGradient(x + w / 2, y + h / 2, 3, x + w / 2, y + h / 2, 34);
    gradient.addColorStop(0, '#ffe6ad');
    gradient.addColorStop(0.6, '#fcb95e');
    gradient.addColorStop(1, '#e8862f');
    ctx.fillStyle = gradient;
    ctx.fillRect(x + 16, y + 20, w - 32, h - 34);
    ctx.fillStyle = '#3a3128';
    ctx.fillRect(x + w / 2 - 3, y + 20, 6, h - 34);
    ctx.fillRect(x + 14, y + 12, w - 28, 7);
    ctx.fillRect(x + 14, y + h - 16, w - 28, 7);
}

interface BuildingTextures {
    map: CanvasTexture;
    emissive: CanvasTexture;
}

let textures: BuildingTextures | null = null;

function drawRegion(
    ctx: CanvasRenderingContext2D,
    region: AtlasRegion,
    drawer: RegionDrawer,
): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(region.x, region.y, region.w, region.h);
    ctx.clip();
    drawer(ctx, region);
    ctx.restore();
}

/** Atlas + emissive mask, drawn once and reused by every material instance. */
function getBuildingTextures(): BuildingTextures {
    if (textures) return textures;

    const mapCanvas = document.createElement('canvas');
    mapCanvas.width = ATLAS_PX;
    mapCanvas.height = ATLAS_PX;
    const ctx = mapCanvas.getContext('2d');
    if (!ctx) throw new Error('[buildings] 2d canvas context unavailable');
    // Loud magenta backdrop: unplanned region sampling is impossible to miss.
    ctx.fillStyle = '#ff00ff';
    ctx.fillRect(0, 0, ATLAS_PX, ATLAS_PX);
    for (const [name, region] of Object.entries(BUILDING_REGIONS) as Array<
        [keyof typeof BUILDING_REGIONS, AtlasRegion]
    >) {
        drawRegion(ctx, region, REGION_DRAWERS[name]);
    }
    for (const region of Object.values(BUILDING_REGIONS)) padRegionEdges(ctx, region);

    // Emissive mask: white only over the window pane area of the atlas, so
    // shutters and walls stay unlit while panes feed the bloom pass.
    const emissiveCanvas = document.createElement('canvas');
    emissiveCanvas.width = ATLAS_PX;
    emissiveCanvas.height = ATLAS_PX;
    const glowCtx = emissiveCanvas.getContext('2d');
    if (!glowCtx) throw new Error('[buildings] 2d canvas context unavailable');
    glowCtx.fillStyle = '#000000';
    glowCtx.fillRect(0, 0, ATLAS_PX, ATLAS_PX);
    const pane = BUILDING_REGIONS.window;
    glowCtx.filter = 'blur(3px)';
    glowCtx.fillStyle = '#ffffff';
    glowCtx.fillRect(pane.x + 33, pane.y + 6, pane.w - 66, pane.h - 12);
    // Lantern glass glows like the window panes.
    const lantern = BUILDING_REGIONS.lantern;
    glowCtx.fillRect(lantern.x + 18, lantern.y + 22, lantern.w - 36, lantern.h - 38);
    glowCtx.filter = 'none';
    // Interior light leaks through the stable's plank gaps (kept under the
    // bloom threshold so walls stay crisp; only the panes and lantern bloom).
    const planks = BUILDING_REGIONS.planks;
    const rows = 7;
    const rowH = planks.h / rows;
    glowCtx.fillStyle = 'rgba(255,255,255,0.38)';
    for (let row = 0; row < rows; row++) {
        glowCtx.fillRect(planks.x + 4, planks.y + row * rowH + rowH - 4, planks.w - 8, 2.5);
    }

    const map = new CanvasTexture(mapCanvas);
    map.colorSpace = SRGBColorSpace;
    const emissive = new CanvasTexture(emissiveCanvas);
    emissive.colorSpace = SRGBColorSpace;

    textures = { map, emissive };
    return textures;
}

/**
 * Building material shared by walls, roofs and window quads. Vertex colors
 * stay off: the atlas carries the facade colours.
 */
export function createBuildingMaterial(): MeshLambertMaterial {
    const { map, emissive } = getBuildingTextures();
    return new MeshLambertMaterial({
        map,
        emissive: '#ffb86a',
        emissiveMap: emissive,
        emissiveIntensity: 1.35,
    });
}
