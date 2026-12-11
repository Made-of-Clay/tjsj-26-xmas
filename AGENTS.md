# Project instructions

## 3D assets (agent-modeling)

- Pipeline and skills live at `~/ai/agent-modeling/`; this repo does not vendor them.
- Run modeling commands from that directory, not from this repo — the skills use root-relative
  paths (`.agents/skills/...`, `pipeline/...`, `assets/<name>/...`).
- Entry skill: `asset-from-reference`. Budgets: `pipeline/budgets.json`. Full docs: `PIPELINE.md`.
- Game constraints override pipeline defaults: vertex colors only, no textures or UVs.
- Copy the finished `assets/<name>/<name>.glb` into `/public/models/`, then swap the placeholder.
- Human checkpoints remain: spec approval and the final report.
- `PLAN.md` step 06 (`docs/plan/steps/06-asset-pipeline.md`) owns the asset work.

<!-- agent-modeling:start -->

## agent-modeling

- Package: agent-modeling 0.3.0 (ref 73dbd61-dirty)
- Installed at: /home/adam/workspace/tjsj-26-xmas/node_modules/.pnpm/agent-modeling@https+++codeload.github.com+Made-of-Clay+agent-modeling+tar.gz+1e9f6f152_9196e5bd4cb9253371577bd79308ea49/node_modules/agent-modeling
- Skills: .agents/skills/
- Pipeline: pipeline/
- Generated work: assets/<name>/
- Start with .agents/skills/asset-from-reference/SKILL.md.
- Only `pipeline/scripts/check_asset.py` decides done. Don't edit
  `spec.json` (without the user's approval), `pipeline/budgets.json`,
  `pipeline/`, or `.agents/skills/`.

Work from this project root. The pipeline/ and .agents/skills/ links point into
node_modules/agent-modeling: do not edit through them. Re-run
`pnpm exec agent-modeling init` after reinstalling the package.
<!-- agent-modeling:end -->undefined
