# Handoff brief — model `mary` (Blender → GLB → Three.js)

Written 2026-12-11, recovered from the interrupted Gemini planning session
(`ses_d99270aa2ffeVQC5RZZHesLSrJ`). Written for a lower-capability model: follow the
steps in order, run every command from the project root, and do not skip the approval gate.

Reference: `src/models/concepts/model-mary.jpeg`.

---

## 0. What already exists

- Blender **5.3.0** verified working headless via `run_in_blender.py` (flatpak wrapper at
  `/home/adam/blender-flatpak/blender`). Do **not** install Blender.
- `@gltf-transform/cli 4.5.1` resolvable inside `node_modules/.pnpm/agent-modeling…` —
  no `pnpm install` needed.
- Ship-ready precedent: `public/models/player_avatar.glb` — 18 named part nodes, **one**
  material `M_Player`, `COLOR_0` on all 18 primitives, 2904 tris,
  `EXT_meshopt_compression` + `KHR_mesh_quantization`, 72 KB.
- `assets/` is gitignored; only the final GLB gets copied into `public/models/`.

## 1. Hard constraints (these decide pass/fail)

| Rule          | Value                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Colour        | **vertex colours only.** No textures, no UV unwrap, no image nodes                                                             |
| Class         | `hero`: ≤ 6 000 tris (pipeline cap 15 000), ≤ 2 materials, ≤ 1 500 000 B GLB, bevel segments ≤ 3 — revised 2026-12-13, see §13 |
| Materials     | exactly **1** — `M_Mary`, Principled BSDF, Base Color ← _Color Attribute_ node                                                 |
| Authored size | **1.0 m tall**, origin `base_center`, front faces **−Y** (Z up). Matches `player_avatar.glb`                                   |
| Node names    | `Arm_L`, `Arm_R`, `Foot_L`, `Foot_R` are **contractual** — the loader throws without them                                      |
| Export        | `optimize.py` **must** get `--keep-names`; otherwise limbs are merged and the loader breaks                                    |
| Done means    | `check_asset.py` exits 0 (13 gates + silhouette IoU ≥ 0.9)                                                                     |

Why 1 m: `AVATAR_SCALE = 0.46` in `src/villager/avatarFigure.ts` = "1 m authored ⇒ toy figure
height". Mary's world scale is therefore `0.46 × MARY.scale (0.75) = 0.345`.

## 2. Prepare the reference views

The sheet must be split; `compare.py` scores each view separately and a caption inside the crop
reads as geometry.

```bash
mkdir -p assets/mary
magick src/models/concepts/model-mary.jpeg -crop 470x730+43+190  +repage assets/mary/ref_front.png
magick src/models/concepts/model-mary.jpeg -crop 400x730+550+190 +repage assets/mary/ref_side.png
```

Which is which (measured, not guessed):

| panel           | W/H       | evidence                                                                        | spec view |
| --------------- | --------- | ------------------------------------------------------------------------------- | --------- |
| left (82–502)   | **0.595** | wider silhouette, broad skin-coloured face mass                                 | `front`   |
| right (567–917) | **0.498** | narrow profile, skin on the **image-right** edge, blue mass trailing image-left | `left`    |

`render_views.py`'s `left` view has image-right = −Y = front, so a face pointing image-right is
`left`. If `check_asset` later reports `wrong_facing`, the answer is to fix the crop, not to flip
the mesh.

## 3. `assets/mary/spec.json` — seed draft

Already run through the real `validate_spec.validate()` in memory: **`ok: true`, 0 errors,
0 warnings**, 11 parts, 1 material, 1268 planned tris.

```json
{
    "schema_version": 1,
    "name": "mary",
    "asset_class": "prop",
    "notes": "Veiled figure from model-mary.jpeg (front + left panels). Toy proportions; authored 1 m tall to match player_avatar.glb.",
    "dimensions_m": { "x": 0.595, "y": 0.498, "z": 1.0 },
    "origin": "base_center",
    "views": [
        { "image": "ref_front.png", "view": "front" },
        { "image": "ref_side.png", "view": "left" }
    ],
    "parts": [
        {
            "name": "Veil",
            "tier": 1,
            "primitive": "uv_sphere",
            "position": [0, 0, 0.78],
            "size": [0.88, 0.92, 0.4],
            "segments": 14,
            "tri_budget": 260,
            "material": "M_Mary",
            "uncertain": true
        },
        {
            "name": "Head",
            "tier": 1,
            "primitive": "uv_sphere",
            "position": [0, 0, 0.74],
            "size": [0.55, 0.5, 0.3],
            "segments": 14,
            "tri_budget": 300,
            "material": "M_Mary",
            "uncertain": true
        },
        {
            "name": "Body",
            "tier": 1,
            "primitive": "cylinder",
            "position": [0, 0, 0.56],
            "size": [0.95, 0.8, 0.34],
            "segments": 12,
            "tri_budget": 220,
            "material": "M_Mary",
            "uncertain": true
        },
        {
            "name": "Skirt",
            "tier": 1,
            "primitive": "cone",
            "position": [0, 0, 0.3],
            "size": [0.96, 0.84, 0.3],
            "segments": 12,
            "taper": 1.0,
            "tri_budget": 180,
            "material": "M_Mary",
            "uncertain": true
        },
        {
            "name": "VeilBack",
            "tier": 2,
            "primitive": "cube",
            "position": [0, 0.12, 0.52],
            "size": [0.44, 0.18, 0.44],
            "tri_budget": 60,
            "material": "M_Mary",
            "uncertain": true
        },
        {
            "name": "Arm_L",
            "tier": 1,
            "primitive": "cylinder",
            "position": [-0.3, 0, 0.5],
            "size": [0.12, 0.14, 0.26],
            "segments": 8,
            "tri_budget": 64,
            "material": "M_Mary",
            "uncertain": true
        },
        {
            "name": "Arm_R",
            "tier": 1,
            "primitive": "cylinder",
            "position": [0.3, 0, 0.5],
            "size": [0.12, 0.14, 0.26],
            "segments": 8,
            "tri_budget": 64,
            "material": "M_Mary",
            "uncertain": true
        },
        {
            "name": "Hand_L",
            "tier": 2,
            "primitive": "uv_sphere",
            "position": [-0.33, -0.02, 0.37],
            "size": [0.09, 0.1, 0.09],
            "segments": 8,
            "tri_budget": 48,
            "material": "M_Mary",
            "uncertain": true
        },
        {
            "name": "Hand_R",
            "tier": 2,
            "primitive": "uv_sphere",
            "position": [0.33, -0.02, 0.37],
            "size": [0.09, 0.1, 0.09],
            "segments": 8,
            "tri_budget": 48,
            "material": "M_Mary",
            "uncertain": true
        },
        {
            "name": "Foot_L",
            "tier": 1,
            "primitive": "cube",
            "position": [-0.09, -0.04, 0.035],
            "size": [0.13, 0.22, 0.07],
            "tri_budget": 12,
            "material": "M_Mary",
            "uncertain": true
        },
        {
            "name": "Foot_R",
            "tier": 1,
            "primitive": "cube",
            "position": [0.09, -0.04, 0.035],
            "size": [0.13, 0.22, 0.07],
            "tri_budget": 12,
            "material": "M_Mary",
            "uncertain": true
        }
    ],
    "materials": [
        {
            "name": "M_Mary",
            "base_color": "#54758E",
            "color_source": "sampled",
            "roughness": 0.85,
            "metallic": 0,
            "needs_texture": false
        }
    ],
    "details": [
        { "name": "face features", "method": "model", "part": "Head", "required": false },
        { "name": "veil hem trim", "method": "model", "part": "Veil", "required": false }
    ],
    "tri_budget_total": 2600,
    "texture_budget": { "max_size": 0, "count": 0 }
}
```

Read this before trusting the part list: positions/sizes are a seed derived from the 10-band
silhouette (§10), not from recognising anatomy. `measure_reference.py` (step 4) replaces them.
Every part is flagged `uncertain` so `validate_spec` lists them and the human approval step sees
exactly what is inferred. **Do not edit `spec.json` after approval without the user's say-so.**

`texture_budget: {0,0}` with no `vertex_colors` key is deliberate: `pipeline/budgets.json` sets
`vertex_colors_ok: false` for `prop`, and `validate_spec.py:123` rejects the _declaration_.
Colours still travel in the GLB as `COLOR_0` — that's how `player_avatar.glb` ships.

## 4. Measure, then correct the spec

```bash
python .agents/skills/blender-core/scripts/run_in_blender.py pipeline/scripts/measure_reference.py -- \
  --image front=assets/mary/ref_front.png \
  --image left=assets/mary/ref_side.png \
  --known z=1.0
```

`--known z=1.0` is the authored-height convention, not a measurement. Use the returned
`dimensions_m`, `views[].colors` and `views[].profile` to replace every `position`/`size` in
`parts[]` (span `[a,b]` ⇒ centre `(a+b)/2`, extent `b−a`).

Then, non-negotiable:

```bash
python pipeline/scripts/validate_spec.py assets/mary/spec.json
```

Expect `"ok": true`. Report `summary`, all 11 `uncertain` paths and any `warnings` to the user,
and **stop for approval** — no modelling before that.

## 5. Blockout

```bash
python .agents/skills/blender-core/scripts/run_in_blender.py pipeline/scripts/blockout.py -- \
  --spec assets/mary/spec.json
```

Creates `assets/mary/mary.blend`, one named object per part. Never rename or delete objects after
this (`--force` destroys work).

## 6. Model — geometry + vertex colours

One script at a time, copied from `.agents/skills/asset-from-reference/references/model_step.py`:

```bash
cp .agents/skills/asset-from-reference/references/model_step.py assets/mary/model_01.py
# edit, then:
python .agents/skills/blender-core/scripts/run_in_blender.py --blend assets/mary/mary.blend assets/mary/model_01.py
python .agents/skills/blender-core/scripts/run_in_blender.py --blend assets/mary/mary.blend pipeline/scripts/budget_report.py -- --spec assets/mary/spec.json
```

Budget report must print every part `left ≥ 0` before you move on. Tier-1 parts first
(silhouette), tier-2 only if the diff images show it matters.

Colouring (do this in the **last** model script, once shapes are final) — the material rule
forbids RGB/Mix nodes, so colour lives in a corner colour attribute and reaches Base Color
through the Color Attribute node:

```python
import bpy

PALETTE = {           # sampled from model-mary.jpeg
    "Veil": "#54758E", "VeilBack": "#4B6579", "Body": "#54758E", "Skirt": "#6C91AD",
    "Head": "#E5BA98", "Hand_L": "#EDC7A7", "Hand_R": "#EDC7A7",
    "Arm_L": "#5D819C", "Arm_R": "#5D819C", "Foot_L": "#B08D72", "Foot_R": "#B08D72",
}

def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def hex_lin(h, a=1.0):
    h = h.lstrip("#")
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (a,)

mat = bpy.data.materials["M_Mary"]
mat.use_nodes = True
nt = mat.node_tree
bsdf = nt.nodes["Principled BSDF"]
attr = nt.nodes.new("ShaderNodeVertexColor")
attr.layer_name = "Col"
nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])

for name, hexcol in PALETTE.items():
    ob = bpy.data.objects[name]
    me = ob.data
    col = me.color_attributes.get("Col") or me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    me.color_attributes.active_color = col
    rgba = hex_lin(hexcol)
    for i in range(len(col.data)):
        col.data[i].color = rgba

bpy.ops.wm.save_mainfile()
print("@@JSON@@" + '{"ok": true}')
```

Hard rules that bite here: Principled BSDF only; the only extra nodes allowed are
`COLOR_ATTRIBUTE`/`VERTEX_COLOR`, `TEX_IMAGE`, `NORMAL_MAP`, `SEPARATE_COLOR`, `UV_MAP`,
`TEX_COORD`, `MAPPING`, `REROUTE`, `FRAME` (`export_glb.py` `ALLOWED_NODES`) — **no** `RGB`,
`Mix`, `ColorRamp`, `Noise`. No Subdivision Surface. Do not unwrap. Same `Col` attribute name on
every part so `join`/`--keep-names` keeps one `COLOR_0` set.

## 7. Export + compress

```bash
python .agents/skills/blender-core/scripts/run_in_blender.py --blend assets/mary/mary.blend \
  pipeline/scripts/export_glb.py -- --out assets/mary/mary.raw.glb

python pipeline/scripts/optimize.py assets/mary/mary.raw.glb assets/mary/mary.glb \
  --spec assets/mary/spec.json --keep-names
```

`--keep-names` is mandatory. Verify the file actually carries what the loader needs:

```bash
python3 -c "import sys;sys.path.insert(0,'pipeline/scripts');import glb;doc,_=glb.read('assets/mary/mary.raw.glb');print(glb.summary(doc));print([p.get('attributes') for m in doc['meshes'] for p in m['primitives']])"
```

Accept only if: every primitive has `COLOR_0`; nodes include `Arm_L Arm_R Foot_L Foot_R`;
`images: 0`; `tris ≤ 3000`; `materials: ['M_Mary']`.

## 8. Gate

```bash
python pipeline/scripts/validate.py assets/mary/spec.json
python pipeline/scripts/check_asset.py assets/mary/spec.json
```

`check_asset` exit **0 = ship**, **1 = fix** (read `renders/<view>_diff.png`: red = missing on
model, green = extra), **3 = escalate** to the user. Max 3 iterations / 1 % minimum improvement,
then `--reset` only after the user edits the spec or chooses retry. `reports/report.md` is the
artifact the user reviews.

## 9. Install in the game (code changes, keep the placeholder fallback)

1. `cp assets/mary/mary.glb public/models/mary.glb`
2. `src/villager/avatarFigure.ts`: export `AVATAR_SCALE` (or accept a scale arg) —
   `export async function loadAvatarRig(url = '/models/player_avatar.glb', scale = AVATAR_SCALE)`
   and `visual.scale.setScalar(scale)`.
3. `src/finale/finale.ts`, after `const mary = new Villager(MARY)`:

```ts
loadAvatarRig("/models/mary.glb", AVATAR_SCALE * (MARY.scale ?? 1)) // 0.46 * 0.75 = 0.345
    .then((rig) => {
        mary.setRig(rig);
        mary.rig.visual.position.x = SIDE_OFFSETS.mary; // setRig replaces the visual, so re-apply
    })
    .catch((error) => console.warn("mary glb failed to load, keeping the placeholder", error));
```

4. `pnpm build && pnpm dev` — check in the finale: Mary at 0.345 m next to Joseph, feet on the
   ground, walks in the trio, no textures.

## 10. Measured appendix (cross-check the model against this)

Front silhouette, z from base, width as a fraction of overall x = 0.595 m:

| z     | 0.90–1.00 | 0.80–0.90 | 0.70–0.80 | 0.60–0.70 | 0.50–0.60 | 0.40–0.50 | 0.30–0.40 | 0.20–0.30 | 0.10–0.20 | 0.00–0.10 |
| ----- | --------- | --------- | --------- | --------- | --------- | --------- | --------- | --------- | --------- | --------- |
| width | 0.59→0.75 | 0.83–0.87 | 0.89–0.91 | 0.91–0.93 | 0.96–0.99 | **1.00**  | 0.80–0.86 | 0.78–0.81 | 0.77      | 0.50–0.56 |

Side depth (fraction of y = 0.498 m): 0.74 at the crown rising to **0.95** at z 0.40–0.60, then
0.55–0.58 below z 0.30; the mass is offset **toward the back** (−0.11 … −0.13) at z 0.30–0.50 —
that trailing lobe is what `VeilBack` is for.

Palette shares (front / side): `#54758E` blue robe 10 % / 19 % · `#6C91AD` lighter blue — / 33 % ·
`#D3C7B0` linen 9 % · `#E5BA98`/`#EDC7A7` skin 11 % · `#B08D72` warm brown 3 %.

Note the proportions: the head + veil mass runs from z ≈ 0.50 to 1.00 (~48 % of the figure) — that
is real, not a misread, and consistent with the toy style in `toyFigure.ts` (robe 0.29 tall on a
0.46 figure, oversized head). Don't "correct" it to normal-human proportions; the silhouette gate
is measured against this.

## 11. Trap list

| Trap                                             | Symptom                                        | Fix                                          |
| ------------------------------------------------ | ---------------------------------------------- | -------------------------------------------- |
| caption in the crop                              | IoU < 0.9, green text blob in `ref_*_diff.png` | re-crop with `y ≥ 180`                       |
| no `--keep-names`                                | loader throws `avatar is missing limbs`        | re-run `optimize.py --keep-names`            |
| `vertex_colors: true` in the spec                | `vertex_colors_not_allowed` error              | omit the key; keep `texture_budget` at `0/0` |
| RGB/Mix node for colour                          | `export_glb.py` refuses to export              | colour attribute + Color Attribute node only |
| second material for the trim                     | `materials_max` / draw-call warning            | one `M_Mary`, per-part vertex colours        |
| `mary.rig.visual.position.x` set before `setRig` | Mary overlaps Joseph                           | re-apply the offset after swapping the rig   |
| rounding the 1 m / 0.345 m convention            | Mary wrong height in the finale                | author 1 m, scale `0.46 × 0.75`              |

## 12. Current pass (model_04 + model_05)

The first shipped pass read as "backpack, hands on the face, no eyes, no hair". What the current
scripts do instead:

- **Back** — `VeilBack` is a 4-triangle cloth strip lying on the robe's back (6 mm proud, curved to
  the body rings), not a slab. Rear view is one smooth blue drape.
- **Hands** — arms run z 0.43–0.57, hands (spheres) z 0.32–0.48 at |x| 0.16–0.25, i.e. wrist height
  at the robe's side, not in front of the face.
- **Face** — the veil's opening is cut as a rectangle to |x| 0.177, z 0.60–0.85 (the width the head
  actually fills). Everything visible through it is the head.
- **Eyes** — two closed, tilted boxes (12 tris each, 6 × 1.2 × 3.8 cm) on the face at x ±0.088,
  z 0.727, rotated to the ellipsoid normal so they hug the curve. Marked with a face float attribute
  `is_eye` so `model_05` can colour them without a second material.
- **Hair** — a fringe on the head's top row (z ≥ 0.812) plus a brown band painted on the veil's
  front-side faces at |x| 0.18–0.23, z 0.60–0.85. That band is where the reference's hair falls;
  painting the veil avoids geometry floating in front of it.

Verify a pass without opening Blender renders: `/tmp/opencode/vlook.py` rasterises the mesh into a
colour-class map (front, side, 3/4, back) using the vertex colours, which is how the defects above
were found. Budget at this pass: 934 tris, 28.6 kB.

Note: the veil is a 16-segment lathe, so openings snap to its face columns (|x| 0.096 / 0.177 / 0.231).
More segments would smooth the opening but push the veil past its 300-tri budget. Superseded 2026-12-13: budgets raised to hero class (§13).

## 13. Budget revision (approved 2026-12-13; spec edit not yet applied)

The 2026-12-11 pass was budget-starved, not shape-starved. The plan's "figures ≤1k" proposal plus a
prop-class spec (total 2,200, part budgets summing 1,200) capped the veil at a 16-segment lathe (§12),
the eyes at 12-tri boxes, and the back drape at a 4-tri strip — and the IoU gate is silhouette-only,
so nothing pushed the poly count up. The GLB shipped at 934 tris / 28.6 kB (31% of the prop ceiling)
while `player_avatar.glb` ships 2,904 tris / 72 kB.

Approved revision (user-approved; apply to `assets/mary/spec.json` when modeling resumes):

- `asset_class`: `prop` → `hero` (matches `steps/06-asset-manifest.md`, which already listed
  `figure_mary.glb` as hero). Vertex colors only is unchanged: hero also has `vertex_colors_ok:
  false`, and colors still ship as `COLOR_0` without declaring it (§3).
- `tri_budget_total`: 2,200 → **6,000** (part budgets sum 5,170, ~14% left unassigned for fixes).

| Part            |    tri_budget | segments | What it buys                                                |
| --------------- | ------------: | -------: | ----------------------------------------------------------- |
| Veil            |   300 → 2,000 |  14 → 24 | 24–32-segment lathe, ~14 rings, front lobe shells, real hem |
| Head            |   280 → 1,200 |  12 → 24 | 24×12+ sphere; eye lenses instead of 12-tri boxes           |
| Body            |     200 → 550 |  12 → 16 | back-flare rings; cord belt painted on, no new part         |
| Skirt           |     160 → 450 |  12 → 16 | wavy hem rows                                               |
| VeilBack        |      12 → 350 |        — | curved cloth shell, not a 4-tri strip                       |
| Arm_L / Arm_R   | 64 → 140 each |   8 → 10 | slight bend, smoother tube                                  |
| Hand_L / Hand_R | 48 → 120 each |   8 → 12 | mitten spheres (12×6)                                       |
| Foot_L / Foot_R |  12 → 50 each |        — | sandal + strap hint                                         |

The part list stays at the same 11 names, so the loader contract (`Arm_L/Arm_R/Foot_L/Foot_R`,
`--keep-names`) is untouched. Dimensions, views, the single `M_Mary` material, `texture_budget 0/0`
and every `uncertain` flag stay as approved. Projected GLB ≈ 100–180 kB (hero cap 1.5 MB); draw
calls stay 11. The measured ring profiles in `model_04.py` remain the silhouette source of truth —
extra segments/rings/folds must stay inside them or the IoU gate (0.9) fails.

Re-work path when modeling resumes (do not start without the user):

1. Apply the spec diff — class, `tri_budget`s and `segments` only.
2. `blockout.py --force` — rebuilds primitives at the new segments (destroys the old `.blend`; the
   model scripts recreate everything).
3. Re-run/adapt `model_01..05` with raised segment constants, keeping the measured profiles.
4. Export → `optimize.py --keep-names` → write `reports/approval.json` (user decision marker) →
   `check_asset.py --reset`.

## 14. Hero pass (2026-12-13) — done, awaiting the user's look check

The §13 rework ran against the approved spec (`asset_class: hero`, total 6,000, parts summing
5,170). `check_asset.py` returns **ship / SHIP_WITH_NOTES** (2026-12-13): **3,010 tris**, 57,496 B,
11 nodes, one `M_Mary`, `COLOR_0` on all 11 primitives, `images: 0`, Meshopt + quantization.
Silhouette: front IoU **0.968**, left IoU **0.940** (gate 0.9; the 2026-12-11 pass was 0.935 / 0.919).
Headroom left: ~3k tris unspent (2,160 of the per-part budgets), all of it optional.

What `model_04.py` now builds (still the same 11 part names, so the loader contract is untouched):

- **Veil**: 32-segment × 15-ring lathe; the face window is a real cut (|x| ≤ 0.212, z 0.575–0.900)
  with a 4 mm folded hem on every open boundary. That hem also removed the "open boundary" look
  without adding a separate part.
- **Head**: 24-segment lathe with a broad jaw (z 0.60 half-width ≈ 0.16, cheeks 0.19); almond eye
  lenses (`is_eye`), tilted brow boxes (`is_brow`), a four-sided nose pyramid and a thin mouth lens
  (`is_mouth`) — all geometry inside `Head`, no new parts.
- **Hair**: curtains between the head and the hood rim from the hairline (z 0.893) down to z 0.59,
  plus a painted fringe on the head above z ≈ 0.84 (brown). The face stays skin to the hood edge.
- **Body/skirt**: 16-segment lathes, waist break at z 0.40, cream under-robe panel and hem.
- **VeilBack**: closed cloth shell parallel to the body's own back facets (4 mm proud), no z-fight.
- **Arms/hands/feet**: 10-segment bell sleeves with a cuff, 12×6 mitten hands hanging at the robe's
  sides, sandal sole + instep block.

Colour previews for the human check: `assets/mary/renders/preview_front.png`, `preview_34.png`,
`preview_side.png`, `preview_back.png` (EEVEE, AgX, vertex colours; the pipeline PNGs `front.png` /
`left.png` are silhouette masks only). Faces measured at their screen positions: eyes ≈ RGB
(55, 50, 47) at x ±0.135 / z 0.703, brow (73, 54, 45) at z 0.783, face skin ≈ (196, 179, 166),
hair (90, 67, 52) at z 0.86, veil (104, 133, 151), hem/linen ≈ (180, 174, 165), foot (85, 60, 46).

Shipped: `public/models/mary.glb` (same file), `pnpm build` green, three.js smoke test green
(11 named meshes, merged body `normal,position,color`, limb pivots at x ±0.16..0.29 / y 0.41..0.57).

## 15. Pregnant belly (2026-12-13, user request)

Mary is pregnant: a blue sphere cap bulges from the robe's front. It is **not a new part** — the
sphere lives inside `Body` (`model_04.py`, tagged `is_belly`; `model_05.py` paints those faces the
tunic cream `#D3C7B0`). 16 × 8 UV sphere, radii 0.132 / 0.115 / 0.130 m, centred (0, −0.062, 0.345):
the front peaks at y = −0.176 at z 0.34 (≈ 4 cm proud of the robe) and the rest is buried, so the
visible cap reads as the tunic stretched over the bump. Vertical extent z 0.26–0.44 (was 0.408
centred, which read as the chest because the body's front recedes to −0.100 at z 0.50).

Effect: 3,010 → **3,234 tris** (Body 400/550), 57,496 → **61,148 B**. Front IoU unchanged at 0.968;
left IoU 0.940 → **0.927** because the reference figure has a flat robe front (ref front ≈ −0.125 at
z 0.425, model now −0.16 there, −0.176 at the bump's peak). Still above the 0.9 gate; `check_asset.py` = ship. QA: no errors, no
warnings (the sphere intersects the body, so it is neither floating nor coplanar). Previews re-rendered.

## 16. Hand-editing the model (`assets/mary/mary_edit.blend`)

`assets/mary/mary_edit.blend` is a copy of the shipped figure for manual work:

- scene `Mary`, one collection `Mary`, the 11 part meshes, one material `M_Mary`, no camera/lights;
- `Col` (BYTE_COLOR, corner domain) on every mesh, wired to Base Color — switch the viewport to
  **Material Preview** (or Vertex Paint mode) to see the colours;
- a `READ_ME` text block inside the file repeats the contract: the 11 part names, the limb
  pivots the game derives from each limb's bounding box, 1 m tall / origin at the base centre,
  no textures, 6,000-tri budget, and the `is_belly` face attribute convention.

The scripts own `mary.blend` (model_04 rebuilds it from scratch, model_05 repaints it), so **do not
hand-edit `mary.blend`** — your work would be overwritten on the next pipeline run. `mary_edit.blend`
is never touched by the scripts.

To ship an edit (from the project root):

```sh
cp assets/mary/mary_edit.blend assets/mary/mary.blend
python3 .agents/skills/blender-core/scripts/run_in_blender.py --blend assets/mary/mary.blend \
    pipeline/scripts/export_glb.py -- --out assets/mary/mary.raw.glb
python3 pipeline/scripts/optimize.py assets/mary/mary.raw.glb assets/mary/mary.glb \
    --spec assets/mary/spec.json --keep-names
python3 pipeline/scripts/check_asset.py assets/mary/spec.json     # must exit 0
cp assets/mary/mary.glb public/models/mary.glb
```

`check_asset.py` runs the mesh QA and the silhouette render on `assets/mary/mary.blend`
(fixed name), which is why step 1 copies the edit file over it. Verified once: exporting from
`mary_edit.blend` gives the same 11 nodes / 3,234 tris and a 61,144 B GLB after `optimize.py`
(the shipped file is 61,148 B).

`assets/` is git-ignored, so this `.blend` is a local file only; say the word if you want it under
version control (an exception in `.gitignore`, or a copy under `docs/`).
