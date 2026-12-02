# plan.md - Starlight & Manger Initial Setup

## Game Overview
- **Description:** A cozy, isometric 2.5D puzzle-builder game where players clear snow/brambles, lay paths, and place lanterns to guide travelers safely to the manger.
- **Theme:** Christian origins of Christmas—emphasizing hospitality, guiding light, and humble gathering.
- **Aesthetics:** Warm, inviting glow contrasting with a cold winter night. Stylized low-poly 3D assets with simple, toy-like figures.
- **Objective:** Complete quiet, peaceful assembly tasks (similar to LEGOs) to build out the scene. Zero-stress, non-competitive progression.

---

## Confirmed Decisions

### Tech Stack & Rendering
- **Engine:** Three.js with `OrthographicCamera` for isometric 2.5D view.
- **Assets:** Low-poly 3D models. Figures styled as simple, toy-like forms for fast custom modeling.

### Gameplay & Mechanics
- **Progression / Win Condition:** Task completion loop (assembly/building feel). Peaceful, zero-stress, non-competitive.
- **Input & Controls:** Mouse wheel + pinch-to-zoom; tap/click for tile interaction.

### Viewport & Responsive Design
- **Zoom Logic:** Screen-size dependent initial zoom (smaller screens start zoomed in; larger screens show wider viewport).

---

## Pending Decisions

### Technical Implementation
- **Tile Placement Logic:** Grid layout rules, adjacency restrictions, and placement validation mechanics TBD.
- **Lighting Pipeline:** Performance/mobile balance TBD (baked lightmaps vs. dynamic point lights vs. low-cost shader setups).

### Asset & Art Pipeline
- **AI-to-3D Workflow:** Final toolchain TBD (AI concept generation -> AI 3D mesh generation -> low-poly optimization).

--h

## Plan Style

gather project-wide notes and guidance to main file, and split work steps into separate files to prevent unrelated steps from reading irrelevant context.
