# log.md — RC Plan Pro Engineering Log

## 2026-12-27 — Baseline & Guardrails Setup
- **Status:** Baseline before Phase 3A (Shop Drawing T-1/T-2 + T-4)
- **Active Invariants:** Static HTML/JS (`file://` & GitHub Pages), no ES modules, `calculateBOQ()` / ปร.4 / ปร.5 unchanged (`0.00` diff), stirrup hooks default to `135°` (`ขอ 135`), stirrup/bar counts use `ceil(span / spacing) + 1`.
- **Carryover Context:**
  - `FTG-PED` full `l_dc` embedment and `F1_CAGE` basket-cage logic preserved.
  - Shop Drawing queue locked: Phase 3A (`T-1`, `T-2`, `T-4`) -> Phase 3B (`T-3` + 4-legged stirrups) -> Phase 4 (3D Rebar Studio) -> Phase 5 (Lapin 3D Results) -> Phase 6 (B/W & Layer checklist).
- **Pending Verification:** `node --check`, zero duplicate HTML IDs, `cmp -s RC_Plan_Pro_v<NEXT>.html index.html`, `sw.js` cache key bump, `runInternalSelfAudit()`, and `390×844` mobile overflow check.

## 2026-12-27 — Phase 3A Verification & Hardening (Beam Shop Drawing T-1/T-2 + T-4)
- **Status:** Completed on baseline `v10.75` (`calculateBOQ()` untouched, `0.00` diff).
- **Note:** Core T-1/T-2/T-4 engine was already present from `v10.73` (`6f1307d`); this pass closed the remaining Phase 3A gaps:
  - Added `_sdBuildLapRefRows()` and compact **มยผ. vs ACI 318 Class B** lap-length reference box (`DB12`, `DB16`, `DB20`, `DB25`, with `* รอวิศวกรยืนยัน`) to both T-2 modal HTML (`sdRenderModal`) and T-2 SVG export (`buildShopDrawingT2Svg`) in `core/shop-drawing.js`.
  - Added explicit `Math.ceil(clearLenMm / sMidMm) + 1` minimum stirrup count guard in `core/shop-drawing.js`.
  - Added visible `NOT FOR ISSUE` badge (`#jd-draft-badge`) and `* รอวิศวกรยืนยัน` legend to `#jd-modal` header in `index.html` (synced to `RC_Plan_Pro_v10.75.html`).
  - Bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.75.1`.
- **Verified By:**
  - `node --check core/shop-drawing.js` & `node --check sw.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v10.75.html` → passed (identical)
  - `git diff core/rc-design.js` → empty (`calculateBOQ()` unchanged)
  - Duplicate HTML ID check → `0` duplicates (`441` IDs)
  - `runInternalSelfAudit()` → `4/4 passed, 0 failed` (`A1-DOM`, `A2-VER`, `A3-MOD`, `A4-NAN`)
  - Playwright `390×844` mobile check → zero horizontal overflow (`390 === 390`) in doc, `#sd-modal`, and `#jd-modal`; `0` console/page errors; exported T-2 SVG contains `<svg>...</svg>`, `ACI Class B`, `มยผ. 40db`, `มยผ. 50db`, `NOT FOR ISSUE`, `* รอวิศวกรยืนยัน`, and `ขอ 135°`.

## 2026-12-27 — Phase 3B Verification & Release Bump (`v10.76`)
- **Status:** Completed on `v10.76` (`calculateBOQ()` untouched, `0.00` diff).
- **Note:** Core T-3 column-head plan, bar-clash/crank engine, X/Y layer swap, white halo mask, terminating hook ticks, 4-legged stirrups (`computeStirrupLegs`, วงนอก+วงใน ขอ 135°), and batch `S-T3` export (`!j.isSample`) were already in `core/column-head-plan.js` and `core/shop-drawing.js` from `v10.74` (`85dd264`). This pass verified all Phase 3B requirements and bumped the patch version to `v10.76`:
  - Renamed `RC_Plan_Pro_v10.75.html` → `RC_Plan_Pro_v10.76.html` and synced byte-for-byte with `index.html`.
  - Updated version strings to `v10.76` in `index.html`, `manifest.json`, `render/svg-sheet.js`, and `RULES.md`.
  - Bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.76`.
- **Verified By:**
  - `node --check core/column-head-plan.js core/shop-drawing.js render/svg-sheet.js sw.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v10.76.html` → passed (identical)
  - `git diff core/rc-design.js` → empty (`calculateBOQ()` unchanged)
  - `runInternalSelfAudit()` → `4/4 passed` (`Data v10.76 | Title ตรงกัน`, `441 IDs, ซ้ำ 0`)
  - `computeStirrupLegs(250, 2, ...)` → `2` legs (`hasInner: false`); `computeStirrupLegs(350, 4, ...)` → `4` legs (`hasInner: true`, `วงนอก+วงใน ขอ 135°`)
  - `renderColumnHeadPlanSVG()` & `buildColumnHeadT3SheetSvg()` → valid `<svg>...</svg>`, `stroke="#ffffff"` halo mask, X/Y swap produces distinct SVG, `NOT FOR ISSUE`, `135°`, `* รอวิศวกรยืนยัน`
  - `jdChSendAllT3ToA3L()` → filters `!j.isSample` and generates `S-T3-*` sheets
  - Playwright `390×844` mobile check → zero horizontal overflow (`390 === 390`) on `#jd-modal` and `#sd-modal`; `0` console/page errors.

## 2026-12-27 — Phase 4 Verification & Release Bump (`v10.77`) — 3D Rebar Studio
- **Status:** Completed on `v10.77` (`calculateBOQ()` untouched, `0.00` diff; no `.rb`/`.glb` export changes in this pass).
- **Note:** Core 3D Rebar Studio (`render/rebar-3d.js`) was already implemented from `v10.75` (`34f81d5`). This pass verified all Phase 4 requirements and bumped the patch version to `v10.77`:
  - Renamed `RC_Plan_Pro_v10.76.html` → `RC_Plan_Pro_v10.77.html` and synced byte-for-byte with `index.html`.
  - Updated version strings to `v10.77` in `index.html`, `manifest.json`, `render/svg-sheet.js`, and `RULES.md`.
  - Bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.77`.
- **Verified By:**
  - `node --check render/rebar-3d.js render/svg-sheet.js sw.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v10.77.html` → passed (identical)
  - `git diff core/rc-design.js` → empty (`calculateBOQ()` unchanged)
  - `runInternalSelfAudit()` → `4/4 passed` (`Data v10.77 | Title ตรงกัน`, `441 IDs, ซ้ำ 0`)
  - `collectModelRebarData3D()` (loaded footing+column+beam test model) → `393` segments, `4` boxes (`1` footing, `1` translucent `pedestal` connecting footing top to floor 1 grade beam base), `4` color groups (`<= 7`: `footing`, `column`, `stirrup`, `beamX`), `0` NaN/Infinity segments or boxes; `radialSegs = window.innerWidth < 768 ? 6 : 8`; F1 hooks bend inward inside `0.075 m` (`7.5 cm`) side cover.
  - `#r3d-cam-bar` (`Iso`/`Top`/`Front`/`Side`/`Fit`), `#r3d-layers`, `#r3d-jd-tab`, `#r3d-jd-snap-btn` (`r3dSendJointSnapshotToA3L` → `r3dCaptureJoint3DSnapshotSvg` PNG-in-SVG) all verified present.
  - Playwright `390×844` mobile check → zero horizontal overflow on document and `#jd-modal`; `0` console/page errors.

## 2026-12-27 — Phase 5 (`v10.78`) — Lapin-Style 3D Analysis Results Panel
- **Status:** Completed on `v10.78` (`calculateBOQ()` untouched, `0.00` diff; no ES modules).
- **Changes:**
  - Added collapsible Lapin-style Analysis Results Card (`#lapin-3d-results-card`, `toggleLapin3DResultsCard()`) inside `#dc-3d-overlay-body` with 5-mode switcher (`Off` / `Moment` / `Shear` / `Axial` / `Deflection`, `setLapin3DForceMode()`), polar legend (`+ แดง` / `− น้ำเงิน`), Scale slider (`#rng-3d-diag-scale` + `#lbl-3d-diag-scale`), live peak/critical callout (`#lapin-3d-peak-val`), and auto-cull toggle (`#chk-3d-label-cull`, default ON).
  - Upgraded `draw3DSingle()` to render **Axial** (`Pu` in kN from `takedown.colAxialTon`) and **Deflection** (`δ` in mm from `bInfo.deltaMm`) alongside **Moment** (`My`, kN·m) and **Shear** (`Vz`, kN), with zoom-based distance culling (`zoom3D < 0.72` hides secondary diagram labels, `< 0.45` hides automatic peak pill, `< 0.60` hides column load tags).
  - Kept `<select id="sel-3d-diagram">` synced for backward compatibility.
  - Renamed `RC_Plan_Pro_v10.77.html` → `RC_Plan_Pro_v10.78.html` (byte-for-byte synced with `index.html`), updated version strings in `index.html`, `manifest.json`, `render/svg-sheet.js`, `RULES.md`, and bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.78`.
- **Verified By:**
  - `node --check render/svg-sheet.js sw.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v10.78.html` → passed (identical)
  - `git diff core/rc-design.js` → empty (`calculateBOQ()` unchanged)
  - `runInternalSelfAudit()` → `4/4 passed` (`451 IDs, ซ้ำ 0`, `Data v10.78 | Title ตรงกัน`)
  - Playwright `390×844` mobile check → all modes verified (`my`: `B1(F1) -9.89 kN·m`, `vz`: `B1(F1) +12.36 kN`, `axial`: `C1(F1) +19.62 kN`, `deflect`: `B1(F1) -0.12 mm`, `none`: `Off`), Scale `1.5×`, collapse/expand toggles work, auto-cull enabled at `zoom3D = 0.4`, zero horizontal overflow (`390 === 390`), `0` console/page errors.

## 2026-12-27 — Phase 6 (`v10.79`) — B/W Architectural View & Layer Checklist
- **Status:** Completed on `v10.79` (`calculateBOQ()` untouched, `0.00` diff; no ES modules).
- **Changes:**
  - Added floating collapsible **Grouped Layer Visibility Checklist Card** (`#p6-layer-card`, `toggleP6LayerCard()`, `setP6Layer()`, `updateP6LayerCardVisibility()`) with **Construction B/W** / **Color** quick toggle synced to `setLineStyle()`.
  - Grouped toggles wired directly into `renderPlanContent()`: **Structure** (`grid`, `footings`, `columns`, `beams`, `slabs`) and **Annotations & Scale** (`footingElev`, `labels`, `autoScale`).
  - Added **zoom-aware typography/stroke scaling** (`zScale`, `strokeScale`, `pxF()`) bounded cleanly for legibility.
  - Added **footing `PC` / `Top` / `Bot` elevation callouts** with nearest-neighbor auto-compact/hide (`>=115px` full, `72–114px` compact, `<72px` hidden so labels never overlap).
  - Added read-only **complete footing summary schedule** (`#p6-ftg-summary-wrap`, `computeP6FootingSummaryRows()`, `renderP6FootingSummaryTable()`) inside `#fl-footing-legend` showing **Concrete, Lean Concrete, Coarse Sand, Formwork, Rebar** columns + grand totals (`calculateBOQ()` unchanged).
  - Renamed `RC_Plan_Pro_v10.78.html` → `RC_Plan_Pro_v10.79.html` (byte-for-byte synced with `index.html`), updated version strings in `index.html`, `manifest.json`, `render/svg-sheet.js`, `RULES.md`, and bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.79`.
- **Verified By:**
  - `node --check render/svg-sheet.js sw.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v10.79.html` → passed (identical)
  - `git diff core/rc-design.js` → empty (`calculateBOQ()` unchanged)
  - `runInternalSelfAudit()` → `4/4 passed` (`467 IDs, ซ้ำ 0`, `Data v10.79 | Title ตรงกัน`)
  - Playwright `390×844` mobile check → `#p6-layer-card` visible, `B/W` synced, all 5 footing summary columns present (`F1`: `0.32 m³`, lean `0.0405 m³`, sand `0.0405 m³`, formwork `1.60 m²`, rebar `36.32 kg`), zero horizontal overflow (`390 === 390`), `0` console/page errors.

## 2026-12-27 — Phase 7 (`v10.80`) — 3D Stair + X-Ray + A4 KaTeX
- **Status:** Completed on `v10.80` (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes:**
  - Added classic global script `core/stair-design.js` (also added to `sw.js` `PRECACHE_ASSETS`):
    - Stair engine (`calculateStairSpec`) supporting `Straight` / `U-turn` / `L-shape` / `Cantilever`, beam-supported & cantilevered landing, inputs (`W`, `H`, `t`, `R`, `T`, `Ll`, `SDL`, `LL`, `fc'`, `fy`).
    - Thai Ministerial Regulation 2566 & ACI 318 checks (`W >= 0.90 m`, `R <= 200 mm`, `T >= 220 mm`, `2R+T`, `h_min = L/20` or `L/10` cantilever, `d`, horizontal-projection loads `w_waist`/`w_step`/`w_u`, `M_u`), bar/tie counts via `ceil(span/spacing)+1`, `ขอ 135°` default hooks, `NOT FOR ISSUE` stamp, and `*` markers.
    - Connected 3D stair flights & landings (`drawStairIn3D`) hooked into `draw3DSingle()`, with translucent X-Ray concrete shell (`opacity: 0.18`, `depthWrite: false` via `getStair3DGeometry()`) and visible interior stair rebar.
    - 2D plan rotation toggle (`0° / 90° / 180° / 270°`, `stCycleRotation()`, `drawStairIn2DPlan`) hooked into `renderPlanContent()`.
    - Printable A4 calculation report (`stBuildA4ReportHtml`) using **KaTeX** (classic script) with automatic offline-safe formatted HTML math fallback for `file://`.
  - Added `#st-nav-btn` and `#st-modal` (all new HTML IDs prefixed with `st-`) in `index.html`.
  - Renamed `RC_Plan_Pro_v10.79.html` → `RC_Plan_Pro_v10.80.html` (byte-for-byte synced with `index.html`), updated version strings in `index.html`, `manifest.json`, `render/svg-sheet.js`, `RULES.md`, and bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.80`.
- **Verified By:**
  - `node --check core/stair-design.js render/svg-sheet.js sw.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v10.80.html` → passed (identical)
  - `git diff core/rc-design.js` → empty (`calculateBOQ()` unchanged)
  - `runInternalSelfAudit()` → `4/4 passed` (`504 IDs, ซ้ำ 0`, `Data v10.80 | Title ตรงกัน`)
  - Playwright `390×844` mobile check → all 4 stair types verified (`straight`, `uturn`, `lshape`, `cantilever`), SVG has `NOT FOR ISSUE` & `ขอ 135°`, A4 KaTeX rendered cleanly (`h_min`, `d`, `w_waist`, `w_step`), rotation cycled `[0, 90, 180, 270, 0]`, `getStair3DGeometry()` returns `opacity: 0.18, depthWrite: false`, zero horizontal overflow (`390 === 390`) on document & `#st-modal`, `0` console/page errors.

## 2026-12-27 — EP.430 Stair Reinforcement Integration (`v10.80.1`)
- **Status:** Completed (`calculateBOQ()` untouched, `0.00` diff; no ES modules).
- **Changes:**
  - Added classic global script `core/stair-ep430.js` (`buildStairEp430Spec`, `renderStairEp430Svg`, `ceilCount`).
  - Wired into `core/stair-design.js` (`stState.supportType`, `drawStairIn3D()` X-Ray main bottom + starter bars + dashed red top `L/4` negative-moment bars, and `stRenderModal()` EP.430 tab/cards).
  - Added `#st-tab-ep430`, `#st-support-type` (`hinge` | `continuous_slab` | `landing_1` | `landing_2`), `#st-pane-ep430` / `#st-ep430-wrap`, and `<script src="core/stair-ep430.js"></script>` in `index.html` (synced byte-for-byte to `RC_Plan_Pro_v10.80.html`).
  - Updated `sw.js` (`CACHE_NAME = 'rc-plan-pro-v10.80.1'`, precached `./core/stair-ep430.js`).
- **Verified By:**
  - `node --check core/stair-ep430.js core/stair-design.js sw.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v10.80.html` → identical
  - `git diff core/rc-design.js` → empty (`calculateBOQ()` unchanged)
  - `runInternalSelfAudit()` → `4/4 passed` (`508 IDs, ซ้ำ 0`, `Data v10.80 | Title ตรงกัน`)
  - Playwright `390×844` mobile check → all 4 `supportType` modes verified (`hinge`: top `none`/0, `landing_1`: top `one`/9, `continuous_slab`/`landing_2`: top `both`/9; bottom starter 9, `L/4 = 860 mm`, `135°`, `NOT FOR ISSUE`, thin-waist `* รอวิศวกรยืนยัน`), zero overflow (`390 === 390`), `0` console/page errors.

## 2026-12-27 — Phase 8 (`v10.81`) — A3 Multi-Span Beam Schedule & Embedment Check
- **Status:** Completed on `v10.81` (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes:**
  - `core/shop-drawing.js`:
    - Stored `elevOffsetM` per span in `generateBeamShopDrawing()` and rendered per-span `bw×bh · ระดับ ±0.00 ม.` notes in `renderBeamElevationSVG()`.
    - Upgraded exploded bar hook callouts in `renderBeamExplodedBarsSVG()` to explicit `12d=<mm>`.
    - Added model-driven `_sdComputeEmbedmentChecks()` (exposed as `window.computeBeamEmbedmentChecks`) checking exterior support available embedment vs required `l_dh`, adjacent span depth/elevation steps (`STEP-*`), and splice confirmation flags (`SPL-CHK`), rendered in `#sd-emb-check-box` (`sdRenderModal`), T-2 SVG export (`buildShopDrawingT2Svg`), and overflow pages (`buildShopDrawingOverflowSvg`).
    - Added `_sdRenderCompactIsoRefSvg()` and `buildShopDrawingOverflowSvg()` (`-T01` overflow schedule pages with compact ISO 3D wireframe reference, `ต้องตรวจ` box, `NOT FOR ISSUE`, and `*` markers).
    - Updated `sdSendToA3L()` to emit `S-014` (T-1), `S-015` (T-2), and automatic `S-015-T01`, `S-015-T02`, ... overflow pages when `bbs.length > 10`.
  - Renamed `RC_Plan_Pro_v10.80.html` → `RC_Plan_Pro_v10.81.html` (byte-for-byte synced with `index.html`), updated version strings in `index.html`, `manifest.json`, `render/svg-sheet.js`, `RULES.md`, and bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.81`.
- **Verified By:**
  - `node --check core/shop-drawing.js render/svg-sheet.js sw.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v10.81.html` → identical
  - `git diff core/rc-design.js` → empty (`calculateBOQ()` unchanged)
  - `runInternalSelfAudit()` → `4/4 passed` (`508 IDs, ซ้ำ 0`, `Data v10.81 | Title ตรงกัน`)
  - Playwright `390×844` mobile check → T-1 has `ระดับ` & `12d=`, T-2 has `EMB-L` & `NOT FOR ISSUE`, overflow page has `ISO 3D REF` & `T-2-T01`; model-driven embedment check flips from `hasIssue: true` (`EMB-L:FAIL, EMB-R:FAIL, STEP-1:WARN, STEP-2:WARN`) on narrow/stepped model to `hasIssue: false` on wide/uniform model; `S-014` & `S-015` created; zero overflow (`390 === 390`), `0` console/page errors.

## 2026-12-27 — Phase 9 (`v10.82`) — Column & Pedestal Detail Sheets (`S-028..S-037`)
- **Status:** Completed on `v10.82` (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes:**
  - Added classic global script `core/column-detail-sheet.js` (also added to `sw.js` `PRECACHE_ASSETS`):
    - `buildColumnSheetSpecs()` groups columns/pedestals with matching footings at `(i, j)`, computes `135°` tie counts via `Math.ceil(heightMm / tieSpaceMm) + 1`, omits unresolved/out-of-range grid labels (NEVER `???`), and flags columns without footings for automatic **`S-037` fallback**.
    - `buildColumnDetailSheetSvg()` renders A3L Pure SVG sheet with **Elevation**, **Magnified Joint View (`1:20`)**, **Top Section Cut** (with `135°` hook ticks), **Compact Spec Table**, `NOT FOR ISSUE` banner, and `*` review notes.
    - `cdSendAllColumnSheetsToA3L()` batch-exports `S-028..S-037` sheets into `slState.sheets`.
  - Added `#cd-btn-send-a3` to `#jd-modal` toolbar and loaded `core/column-detail-sheet.js` in `index.html`.
  - Renamed `RC_Plan_Pro_v10.81.html` → `RC_Plan_Pro_v10.82.html` (byte-for-byte synced with `index.html`), updated version strings in `index.html`, `manifest.json`, `render/svg-sheet.js`, `RULES.md`, and bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.82`.
- **Verified By:**
  - `node --check core/column-detail-sheet.js render/svg-sheet.js sw.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v10.82.html` → identical
  - `git diff core/rc-design.js` → empty (`calculateBOQ()` unchanged)
  - `runInternalSelfAudit()` → `4/4 passed` (`509 IDs, ซ้ำ 0`, `Data v10.82 | Title ตรงกัน`)
  - Playwright `390×844` mobile check → `S-028` (`1:20`, `TOP SECTION CUT`, `COMPACT SPEC TABLE`, `135°`, `NOT FOR ISSUE`, no `???`), `S-037 Fallback` (no-footing column), out-of-range grid `i:99,j:99` cleanly omitted (`gridLabels: []`, no `???`), `cdSendAllColumnSheetsToA3L()` emits `['S-028', 'S-029']`, zero overflow (`390 === 390`) on document & `#jd-modal`, `0` console/page errors.

## 2026-12-27 — Phase 10 (`v10.83`) — A3 BBS Multi-Column Schedule (`S-301..S-308`) & Stair Schedule (`S-201`)
- **Status:** Completed on `v10.83` (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes:**
  - Added classic global script `core/bbs-schedule-sheets.js` (precached in `sw.js`):
    - `buildBbsMultiColumnData()` aggregates all 7 required element groups (`footing`, `pedestal`, `grade_beam`, `column`, `slab`, `stair`, `lintel`) + total-length summary by bar size marked **`ยังไม่เผื่อเศษ`**.
    - `renderCompactBarShapeSvg()` draws compact inline SVG bending shapes (`straight`, `hook90`, `ubend`, `stirrup135`, `lbar`, `stair_z`).
    - `buildBbsSheetSvg()` renders multi-column A3L sheets (`S-301..S-308`) with `135°` default hooks, `NOT FOR ISSUE`, `*`, and `"ยังไม่เผื่อเศษ"`.
    - `buildStairScheduleS201Svg()` renders `S-201` / `ST117` stair detail + schedule sheet reading live `calculateStairSpec()` & `buildStairEp430Spec()`.
    - `p10SendAllBbsAndStairToA3L()` batch-exports `S-201` and `S-301..S-308` to `slState.sheets`.
  - Added `#bbs-btn-send-a3` button to `#sd-modal` toolbar and loaded `core/bbs-schedule-sheets.js` in `index.html`.
  - Renamed `RC_Plan_Pro_v10.82.html` → `RC_Plan_Pro_v10.83.html` (byte-for-byte synced with `index.html`), updated version strings in `index.html`, `manifest.json`, `render/svg-sheet.js`, `RULES.md`, and bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.83`.
- **Verified By:**
  - `node --check core/bbs-schedule-sheets.js render/svg-sheet.js sw.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v10.83.html` → identical
  - `git diff core/rc-design.js` → empty (`calculateBOQ()` unchanged)
  - `runInternalSelfAudit()` → `4/4 passed` (`510 IDs, ซ้ำ 0`, `Data v10.83 | Title ตรงกัน`)
  - Playwright `390×844` mobile check → all 7 groups present, `S-301` & `S-201` (`ST117`) contain `ยังไม่เผื่อเศษ`, `135°`, `NOT FOR ISSUE`, `*`; `p10SendAllBbsAndStairToA3L()` created `['S-201', 'S-301'..'S-308']`; zero overflow (`390 === 390`) on document & `#sd-modal`; `0` console/page errors.

## 2026-12-27 — Post-Mortem Fix (`v10.83.1`): `ST-01` A3 Stair Sheet EP.430 Rebar & ISO Callouts
- **Scope / File:** `index.html` (`drawStairShopDrawingSheet()` & `#stairdetail-control-bar`), `RC_Plan_Pro_v10.83.html`, `sw.js`.
- **Symptom:** The actual `ST-01` A3 Stair Sheet (`viewMode === 'stairdetail'`) still rendered bare concrete `Section A-A` and `Step Detail` without EP.430 rebar, and 3D ISO callouts (`Landing Thk: 36`, `R=17.8 / T=25`) risked overlapping the stair body.
- **Root Cause:** `core/stair-ep430.js` had been wired into `#st-modal` and the 3D X-Ray view, but `drawStairShopDrawingSheet()` in `index.html` was still drawing the legacy bare concrete section.
- **Fix:**
  - Added `#stairdetail-ep430-support` dropdown (`landing_2` default, `continuous_slab`, `landing_1`, `hinge`) inside `#stairdetail-control-bar`.
  - Replaced legacy bare `Section A-A` and `Step Detail` in `drawStairShopDrawingSheet()` with EP.430 reinforcement driven by `buildStairEp430Spec()` (blue main bottom + starter extensions, red dashed top `L/4` bars, green distribution dots, `ขอ 135°`, `NOT FOR ISSUE`, and `*`).
  - Repositioned all 4 3D ISO callouts into outer margins with white rounded pill backgrounds so labels never overlap stairs.
  - Bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.83.1` and synced `index.html` ↔ `RC_Plan_Pro_v10.83.html` byte-for-byte (`calculateBOQ()` untouched, `0.00` diff).
- **Verified By:**
  - `node --check sw.js`, `cmp -s index.html RC_Plan_Pro_v10.83.html`, `git diff core/rc-design.js` (empty)
  - `runInternalSelfAudit()` → `4/4 passed` (`511 IDs, ซ้ำ 0`, `Data v10.83 | Title ตรงกัน`)
  - Playwright desktop screenshot of actual `ST-01` A3 canvas (`st01_a3_ep430_zoom.png`) + `390×844` mobile check (`0` overflow, `0` console/page errors).

## 2026-12-27 — S-11 Style Precast Plank Slab (`PS`) Detail (`v10.83.2`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes:**
  - Added `renderPrecastSlabS11SVG(spec, styleMode)` (exposed as `window.renderPrecastSlabS11SVG`) and delegated `spec.type === 'SL-PRECAST'` inside `renderSlabBeamSVG()` in `index.html` (synced byte-for-byte to `RC_Plan_Pro_v10.83.html`):
    - Renders both **`รูปตัด A-A S1 (แนว L)`** (`1:20`) and **`รูปตัด B-B S1 (แนว B)`** (`1:20`) with `0.05` PS plank + `0.05` topping = **`0.10`** total thickness, plank joints, and wiremesh dots spaced `@0.20`.
    - 3 crisp dashed leader callouts at top-right reading actual model mesh/live load when customized (defaulting to `ตะแกรง RB6@0.20 (ลวดตะแกรงหรือเหล็ก) *` & `แผ่นพื้นสำเร็จรูป PS หนา 0.05 (นน.จร 200 กก./ตร.ม.) *` with `*` assumption markers).
    - Overall `L` / `B` dimension lines below, `0.10` total thickness at left edge, crisp outer frame, and `NOT FOR ISSUE` stamp.
  - Bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.83.2`.
- **Verified By:**
  - `node --check sw.js`, `cmp -s index.html RC_Plan_Pro_v10.83.html`, `git diff core/rc-design.js` (empty)
  - `runInternalSelfAudit()` → `4/4 passed` (`512 IDs, ซ้ำ 0`, `Data v10.83 | Title ตรงกัน`)
  - Playwright visual screenshot (`ps_slab_s11_v2.png`) + `390×844` mobile check (`0` overflow, `0` console/page errors).

## 2026-12-27 — `ST-01` A3 Stair Sheet Rev2 Refinement (`v10.83.3`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`index.html` synced byte-for-byte to `RC_Plan_Pro_v10.83.html`):**
  - Lower flight (`±0.00` to `+1.60`): scissor/crossed bars (`เหล็กไขว้ที่จุดหัก ≥0.30ม.`) extend straight into landing slab inside `cover = 25 mm`.
  - Upper flight (`+1.60` to `+3.20`): continuous bottom main bar (`DB12@0.20`), top negative-moment bars (`DB12@0.25`, `L/4 ≥ 0.30 m`).
  - Distinct distribution bars (`RB9@0.15`), starter bars into `LB 200×350` edge beam (`12d / lap 500 mm`), and mid-span anti-crack/support bar (`DB10@0.25`, explicitly labeled non-flexural).
  - Notes & Schedule cleanup: `cover = 25 mm (20 mm*)`, `FINISH: ผิว 100 kg/m²` (no `7.100` typo), `ขอ 135°`, `NOT FOR ISSUE`, and explicit `เสา SC1 ยังไม่ได้ตรวจ *`.
  - Bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.83.3`.
- **Verified By:**
  - `node --check sw.js`, `cmp -s index.html RC_Plan_Pro_v10.83.html`, `git diff core/rc-design.js` (empty)
  - `runInternalSelfAudit()` → `4/4 passed` (`511 IDs, ซ้ำ 0`, `Data v10.83 | Title ตรงกัน`)
  - Playwright screenshot (`st01_a3_rev2.png`) + `390×844` mobile check (`0` overflow, `0` console/page errors).

## 2026-12-27 — `ST-01` A3 Stair Sheet Visual Polish (`v10.83.4`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`index.html` synced byte-for-byte to `RC_Plan_Pro_v10.83.html`):**
  - `Section A-A`: shifted vertical `H = 3200 mm` dimension line to `hDimX = secX0 - 44` (label at `hDimX - 8`) and moved `MID (+1.60)` into a clean white halo pill at `secX0 + 4, sMidY - 22` (above the `เหล็กไขว้ที่จุดหัก ≥0.30ม.` callout) so labels never overlap.
  - `Section A-A`: moved `DB10@0.25 (กันร้าว/ยึดกลางช่วง)` up-left into open white space (`secX0 + sLandW + 4, sTopY + 14`) with a rounded white pill and amber leader arrow pointing to Flight 2.
  - `Step Detail`: repositioned the red dashed top bar strictly inside the concrete step/waist polygon (`(dtX+10, dtY-22) → (dtX+74, dtY-40) → (dtX+124, dtY-78)`) alongside the blue main bottom bar and green distribution dots.
  - Bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.83.4`.
- **Verified By:**
  - `node --check sw.js`, `cmp -s index.html RC_Plan_Pro_v10.83.html`, `git diff core/rc-design.js` (empty)
  - `runInternalSelfAudit()` → `4/4 passed` (`511 IDs, ซ้ำ 0`, `Data v10.83 | Title ตรงกัน`)
  - Playwright screenshot (`st01_a3_rev3.png`) visually inspected + `390×844` mobile check (`0` overflow, `0` console/page errors).

## 2026-12-27 — Stair WSD (EIT 011007-19) & HCA Optimizer (`v10.83.5`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes:**
  - Added classic global script `core/stair-wsd-hca.js` (precached in `sw.js`):
    - Exact 7-step WSD calculation (`calculateStairWsd`): Materials (`Ec`, `Es`, `n`, `fc`, `fs` SR24/SD30/SD40), Geometry & Min Thickness (`Sr <= 20`, `Th >= 25`, `T_less`: `L/20` / `L/24` / `L/28` / `L/10`), Horizontal Load (`Wt = Wr + Ws + DL_other + LL`), Flexure & Depth (`k, j, R, M, d_req, dr`), Shear (`V <= Vc`), Main Steel (`As_req` vs `As_prov`, `ceil(W/sp)+1`), Shrinkage/Temp & Step Steel (`rho_t`, zigzag, `RB9 = 2 * Nt` corner bars, `ขอ 135°`).
    - Optional deterministic **HCA Optimizer** (`optimizeStairWsdHCA`): starts from `S = 30 cm` & dense large steel (`DB28@10` + feasible temp steel), up to `3,000` neighbor steps minimizing `f(x) = Vc*Cc + Ws*Cs + Vf*Cf` with editable unit prices (`Cc=2431`, `Cs=31.19–33.33`, `Cf=770`).
    - Clean printable Thai report (`renderStairWsdReportHtml`) titled `รายการคำนวณบันได คสล. — วิธีหน่วยแรงใช้งาน (WSD, วสท. 011007-19)` with `PASS`/`FAIL` badges, `NOT FOR ISSUE`, `* รอวิศวกรยืนยัน`, and side-by-side **HCA vs. Current/Manual** comparison table (`%` diff).
  - Wired `#st-tab-wsd`, `#st-pane-wsd` (all new IDs prefixed `st-`), and `<script src="core/stair-wsd-hca.js"></script>` into `#st-modal` in `index.html` (synced byte-for-byte to `RC_Plan_Pro_v10.83.html`) and `core/stair-design.js`.
  - Bumped `CACHE_NAME` in `sw.js` to `rc-plan-pro-v10.83.5` and precached `./core/stair-wsd-hca.js`.
- **Verified By:**
  - `node --check core/stair-wsd-hca.js core/stair-design.js sw.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v10.83.html` → identical (`CMP_OK`)
  - `git diff core/rc-design.js` → empty (`calculateBOQ()` unchanged)
  - Paper Example 1 unit test (`LL=300, landing=1.0m, L=3.0m, H=1.35m, fc'=180, SD30`): Manual `S=18, DB16@15` (`11,654 ฿`, PASS) vs HCA `S=19, DB12@20, DB10@20` (`10,727 ฿`, PASS, **`-7.96%`**, 19 accepted moves from start `23,040 ฿`).
  - `runInternalSelfAudit()` → `4 / 4 passed` (`524 IDs, ซ้ำ 0`, `Data v10.83 | Title ตรงกัน`).
  - Playwright screenshot (`st_wsd_hca.png`) + `390×844` mobile check (`doc: 0 px`, `st_modal: 0 px` overflow, `0` console/page errors).

## 2026-12-27 — Hotfix: Stray Duplicate Tail After `</html>` (`v10.83.6`)
- **Date:** 2026-12-27
- **Scope / File:** `index.html`, `RC_Plan_Pro_v10.83.html`, `sw.js`
- **Symptom:** Raw JS text starting with `, 68, 68, ${(alpha * 0.22).toFixed(2)})`; ... function jtfJumpToItem(idx)` leaked visibly into the page body and froze/broke the app on mobile.
- **Root Cause:** Commit `4adbfc2` left 95 trailing bytes/lines from an older tail appended after the legitimate closing `</body></html>` at line 23066, causing browsers to render the unenclosed JS text as body content and reload Layers 5–6 scripts a second time.
- **Fix:** Removed lines 23067–23161 after `</html>` in `index.html`, synced byte-for-byte to `RC_Plan_Pro_v10.83.html`, and bumped `sw.js` cache key to `rc-plan-pro-v10.83.6`.
- **Verified By:** `node --check` on all external & extracted inline `<script>` blocks, `cmp -s index.html RC_Plan_Pro_v10.83.html`, `runInternalSelfAudit()` 4/4, and Playwright `390×844` mobile check (0 raw JS text, 2D canvas rendered, 0 console/page errors).

## 2026-12-31 — BIM Phase 1: Parametric Steel Roof Framing & Standalone QTO (`v10.84`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes:**
  - Added classic global script `core/roof-steel.js` (precached in `sw.js` `rc-plan-pro-v10.84`):
    - Roof types: `gable` (ทรงจั่ว), `hip` (ทรงปั้นหยา), `monopitch` (ทรงหมาแหงน) with dynamic building footprint & ring-beam/ridge elevation calculation from active `gridX`/`gridY`/`LEVEL_Z`.
    - Parametric catalog (`C100..C200`, `BOX50..BOX100`), roofing presets (`RF1` PU Metal Sheet, `RF2` CPAC, `RF3` ลอนคู่), pitch/overhang, ring beam type (`RC (RB1)` / `Steel 2×C` / `Steel Box`), twin `2×C` ridge toggle, hip rafter, rafter/purlin spacing (`ceil(span/spacing)+1`), king post & tie toggle, and standalone Roof QTO + `Export CSV`.
  - Integrated dedicated `THREE.Group` named `roofSteelGroup` (crisp steel blue `#1d4ed8`/`#2563eb` with dark `EdgesGeometry`, actual section dimensions, twin offset `2×C`, purlins sitting on top of rafters) into `render/rebar-3d.js` with quick `🏠 หลังคา` toggle in `#r3d-layers` & `#dc-3d-overlay`.
  - Added responsive `#rs-modal` ("หลังคาเหล็ก") with Light/Dark theme support and `#rs-nav-btn` in `#nav-menu-details`.
  - Bumped `v10.83` → `v10.84` (`schemaVersion: 176`), synced `index.html` ↔ `RC_Plan_Pro_v10.84.html`, removed `RC_Plan_Pro_v10.83.html`, and updated `manifest.json`, `render/svg-sheet.js`, `sw.js`.
- **Verified By:**
  - `node --check core/roof-steel.js render/rebar-3d.js sw.js` + extracted inline `<script>` checks (`19/19` balanced, `0` ES modules)
  - `cmp -s index.html RC_Plan_Pro_v10.84.html` (`CMP_OK`) & `git diff core/rc-design.js` (empty)
  - `runInternalSelfAudit()` → `4/4 passed` (`564 IDs, ซ้ำ 0`, `Data v10.84 | Title ตรงกัน`)
  - BOQ invariance: `6,684.578` kg rebar / `65.499` m³ concrete (`0.00` diff)
  - Playwright Desktop + Mobile (`390×844`): Gable (`53` members, `1,692.5 kg`, `95` bars), Hip (`86` members, `1,507.7 kg`, `87` bars), Monopitch (`38` members, `1,700.1 kg`, `91` bars), `roofSteelGroup` toggle ON/OFF verified, `0` overflow, `0` console/page errors; visual audit caught & fixed `#rs-qto-card h3` Light-theme text contrast.

## 2026-12-31 — CAD UX Enhancements: Safe Numeric Inputs, 5-Scope Column Bar, Multi-Select & Auto Slab DL (`v10.85`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes:**
  - Added classic global script `core/cad-ux-enhancements.js` (precached in `sw.js` `rc-plan-pro-v10.85`):
    1. **UX 1 — Safe Numeric Inputs:** Converted 49 numeric `oninput` handlers (`index.html`, `render/svg-sheet.js`) to `onchange` and installed global commit-on-`Enter`/`blur` validation so mid-typing values (e.g., typing `3` → `35` or `300`) are never clamped or overwritten mid-keystroke.
    2. **UX 2 — Floating 5-Scope Column Size Editor Bar (`#ux-col-bar`):** Single-click any column in `SELECT (V)` mode to edit `W × D (cm)` with 5 scopes (`เฉพาะต้นนี้`, `แนวนี้ทุกชั้น`, `ทุกต้นในชั้นนี้`, `ทุกต้นทั้งอาคาร`, `เฉพาะ Type เดียวกัน`) and live affected count badge (`กระทบ X ต้น`) + Undo support.
    3. **UX 3 — Multi-Select (`Ctrl+Click` & Mobile `#ux-btn-multiselect`):** Select multiple columns, beams, slabs, or footings with cyan dashed canvas highlights and batch-change their type via `#ux-multi-bar` (`Esc` clears selection).
    4. **UX 4 — Auto Slab DL (`24 × thickCm`):** Added `#slab-dl` + live formula hint (`= 24 × X ซม.`) in `#slab-panel` that auto-updates on `#slab-thick` / `#slab-type` changes (`10 → 20 cm` updates `240 → 480 kg/m²`) without overwriting saved slab DL on file load.
  - Bumped `v10.84` → `v10.85` (`schemaVersion: 177`), synced `index.html` ↔ `RC_Plan_Pro_v10.85.html`, removed `RC_Plan_Pro_v10.84.html`, updated `sw.js`, `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks (`20` script tags balanced, `0` ES modules), `cmp -s index.html RC_Plan_Pro_v10.85.html`, `git diff core/rc-design.js` empty.
  - `runInternalSelfAudit()` → `4/4 passed`, BOQ baseline `6,684.578 kg` / `65.499 m³` (`0.00` diff).
  - Playwright E2E (`task-1439`): UX 1 (`"3"` → `"35"` mid-typing intact), UX 2 (5 scopes `1/3/16/48/24` + batch `35×35` applied to 3-floor stack), UX 3 (3 beams batch-changed to `B2`), UX 4 (`0.20 m → 480`, `S2 0.12 m → 288`), Mobile `390×844` `0` overflow, `0` console/page errors.

## 2026-12-31 — 3D Rebar Audit Round 1: Secondary–Primary Beam Layering, Hanger Stirrups & Column Continuity (`v10.85.2`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`render/rebar-3d.js`, `sw.js`):**
  - **Secondary–Primary Beam (`SB-PB`):** Detect supporting primary beam(s) at each SB end; enforce exact bar-layering (`SB` top bar strictly under `PB` top bar, `SB` bottom bar strictly on top of `PB` bottom bar even on flush-depth beams); added missing 90° **UP** bottom hooks tucked 18 mm inside top DOWN hooks; added **Hanger Stirrups** (3 closed `>= RB9` loops @ 6 cm on BOTH faces of every supporting PB intersection); updated beam stirrup counts to `Math.ceil(len / spacing) + 1` per `RULES.md` §2.
  - **Floating Column Fix (Transfer Column & Single-Floor Continuity):** Columns on `floor >= 1` with no column below (Transfer Columns) now descend into the supporting beam (`yBot - beamH + 0.055`) with 90° inward anchorage hooks; single-floor mode (`floorFilter !== 'all'`) extends column bars down through the beam joint core with tightened joint shear ties (`<= 10 cm`) so columns never appear floating above beams.
  - Bumped `sw.js` cache key to `rc-plan-pro-v10.85.2`.
- **Verified By:**
  - `node --check render/rebar-3d.js sw.js`, `cmp -s index.html RC_Plan_Pro_v10.85.html`, `git diff core/rc-design.js` empty.
  - Playwright 3D geometry check: flush `SB1 (0.15×0.40)` on `PB (0.20×0.40)` → `sbTopY (3.117) < pbTopY (3.136)`, `sbBotY (2.885) > pbBotY (2.864)`, `8` vertical end hooks (4 down + 4 up), `12` hanger stirrup loops (3/side × 2 sides × 2 ends); Transfer Column `C2 (6-DB16)` descends to `y = 2.855 m` with `6` 90° inward base hooks; single-floor `floorFilter: 2` extends to `2.840 m`; BOQ `6,684.578 kg` unchanged (`0.00` diff); `0` errors.

## 2026-12-31 — 3D Rebar Joint Detailing Round 1 Release (`v10.86`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes:**
  - Refined `render/rebar-3d.js`: secondary beam stirrups stop cleanly `50 mm` outside supporting primary beam side faces (never drawn inside PB core); upgraded column intermediate lap splice to standard `40d` (`min 0.50 m`) and roof inward bend to `12d`.
  - Bumped `v10.85` → `v10.86` (`schemaVersion: 178`), synced `index.html` ↔ `RC_Plan_Pro_v10.86.html`, removed `RC_Plan_Pro_v10.85.html`, updated `sw.js` (`rc-plan-pro-v10.86`), `manifest.json`, and `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks, `cmp -s index.html RC_Plan_Pro_v10.86.html`, `git diff core/rc-design.js` empty.
  - `runInternalSelfAudit()` → `4/4 passed`, BOQ baseline `6,684.578 kg` / `65.499 m³` (`0.00` diff), mobile `390×844` `0` overflow, `0` console/page errors.
  - Visually verified close-up 3D screenshots (`v1086_closeup_sb_pb.png` & `v1086_closeup_bc_joint.png`): SB bottom bars rest on top of PB bottom bars with 90° UP hooks, SB top bars pass under PB top bars with 90° DOWN hooks, 3-per-side hanger stirrups flank the SB face, and green column bars run continuously through the beam-column joint with zero floating gap.

## 2026-12-31 — 3D Rebar Joint Detailing Round 2: Beam–Column Joints (`v10.87`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`render/rebar-3d.js`, `sw.js`, `index.html`, `RC_Plan_Pro_v10.87.html`, `manifest.json`, `render/svg-sheet.js`):**
  - **X–Y Orthogonal Bar Layering:** Separated `beamY` bars cleanly 1 full bar layer (`24–28 mm`) inside `beamX` bars at all orthogonal joints (`xyDeltaMm = 24 mm`, zero collision).
  - **50 mm Clear Beam Stirrups:** Primary beam stirrups now read actual column dimensions at both ends (`colHalf1`, `colHalf2`) and start/stop strictly `50 mm` outside column faces (`beamStirInCol = 0`).
  - **Exterior / Corner Far-Core Hooks:** Terminating beam ends extend past column centerline toward the far face (stopping inside column cover + tie) before bending 90° (`12d`: top DOWN, bottom UP tucked `18 mm` inside).
  - **Joint Core Column Ties:** Verified 3 tight closed horizontal column ties (`≤ 10 cm`) inside the beam-column joint core with continuous green column bars (`40d` lap splice, zero floating gap).
  - Bumped `v10.86` → `v10.87` (`schemaVersion: 179`), synced `index.html` ↔ `RC_Plan_Pro_v10.87.html`, removed `RC_Plan_Pro_v10.86.html`, bumped `sw.js` to `rc-plan-pro-v10.87`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js`, `cmp -s index.html RC_Plan_Pro_v10.87.html`, `git diff core/rc-design.js` empty.
  - Playwright (`task-1536`): `auditPass = true`, `boqRebar = 6,684.578 kg` (`0.00` diff), `xyDeltaMm = 24`, `beamStirInCol = 0`, `colJointTies = 3`, `cornerExtBars = 3`, `0` errors; visually confirmed via `v1087_bc_int_closeup.png` and `v1087_bc_corner_closeup.png`.

## 2026-12-31 — 3D Rebar Column Crank / Joggle (1:6 Slope, 3-Segment InstancedMesh) (`v10.88`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`render/rebar-3d.js`, `sw.js`, `index.html`, `RC_Plan_Pro_v10.88.html`, `manifest.json`, `render/svg-sheet.js`):**
  - Replaced straight colliding starter bars with **3-segment diagonal cranked bars** (straight up to beam soffit → diagonal inward crank at `slope <= 1:6` inside beam depth → straight vertical `40d` lap splice sitting cleanly inside straight upper column bars) for both Floor-0 pedestals through Grade Beams and all intermediate floor columns (handles both same-size `16–25 mm` clearance and upper-column size reductions).
  - Bumped `v10.87` → `v10.88` (`schemaVersion: 180`), synced `index.html` ↔ `RC_Plan_Pro_v10.88.html`, removed `RC_Plan_Pro_v10.87.html`, updated `sw.js` (`rc-plan-pro-v10.88`), `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js`, `cmp -s index.html RC_Plan_Pro_v10.88.html`, `git diff core/rc-design.js` empty.
  - Playwright (`task-1570`): `crankCount = 136`, `minSlope = 6.0` (`<= 1:6` verified), `instancedMeshes = 5` (`<= 7`), `auditPass = true`, `boqRebar = 6,684.578 kg` (`0.00` diff), `0` errors; visually confirmed via `v1088_col_crank_closeup.png`.

## 2026-12-31 — 3D Rebar Joint Detailing Round 3: Footing–Pedestal Joint (`v10.89`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`render/rebar-3d.js`, `sw.js`, `index.html`, `RC_Plan_Pro_v10.89.html`, `manifest.json`, `render/svg-sheet.js`):**
  - **Perimeter Confining Hoops (`เหล็กรัดรอบฐานราก`):** Added 1–2 closed horizontal perimeter confining hoops on spread & multi-pile footings tying the 90° bent-up mat legs inside the `7.5 cm` side cover (and updated mat bar count to `ceil(span/spacing)+1` per `RULES.md` §2).
  - **Exact Dowel Seating & Outward/Inward Hooks:** Pedestal starter dowels rest precisely on top of the footing mat top layer (`dowelSeatY = -1.447 m` above `matMinY = -1.475 m`, never piercing the `7.5 cm` bottom cover) with 90° outward hooks inside the `7.5 cm` side cover on wide spread/multi-pile footings (and inward hooks on narrow `0.50×0.50` F1 caps).
  - **Holding Ties & GB Joint Ties:** Placed 2–3 pedestal holding ties (`ปลอกล็อกเดือยเสา`) inside the footing depth plus tightened ties (`≤ 10 cm`) inside the Grade Beam joint core.
  - Bumped `v10.88` → `v10.89` (`schemaVersion: 181`), synced `index.html` ↔ `RC_Plan_Pro_v10.89.html`, removed `RC_Plan_Pro_v10.88.html`, updated `sw.js` (`rc-plan-pro-v10.89`), `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js`, `cmp -s index.html RC_Plan_Pro_v10.89.html`, `git diff core/rc-design.js` empty.
  - Playwright (`task-1601`): `hasPerimeterHoop = true`, `dowelOnTopOfMat = true` (`-1.447 > -1.475`), `outwardInsideCover = true` (`0.268 <= 0.425`), `holdTiesInFooting = 2`, `instancedMeshes = 5`, `auditPass = true`, `boqRebar = 6,684.578 kg` (`0.00` diff), `0` errors; visually confirmed via `v1089_ftg_ped_closeup.png`.

## 2026-12-31 — 3D Rebar Joint Detailing Round 4: Slab–Beam Joints (1W/2W + Precast PS) & 3D Stair Rebar ST-01 (`v10.90`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`render/rebar-3d.js`, `sw.js`, `index.html`, `RC_Plan_Pro_v10.90.html`, `manifest.json`, `render/svg-sheet.js`):**
  - **Cast-in-Place Slab–Beam Joints (`1W`/`2W`/`S1`/`S2`/`GS`):** Upgraded 2-way bottom mesh with 90° upward end hooks inside beams + top negative `L/4` bars extending into supporting beam cores and bending 90° downward (`12d`), vertically offset (`yTop - 0.022` / `yTop - 0.032`) to avoid colliding with primary beam top longitudinal bars.
  - **Precast Slab (`PS`/`SP`) Joints:** Added topping wire/temperature mesh + negative crack-control dowels (`เหล็กหนวดกุ้ง/กันร้าว PS`) with 90° downward `12d` hooks into supporting beams.
  - **3D Stair Rebar (`ST-01`):** Added Section F rendering `stairs` U-stair entries with translucent mid-landing slab & Landing Beam `LB (0.20×0.35)` (rebar + stirrups), inclined Flight 1 & Flight 2 `DB12` top/bottom main bars, `RB9` transverse distribution bars, mid-landing **Scissor Bars (`เหล็กไขว้ชานพัก`)** crossing through the re-entrant knee, and upper floor beam **Starter Bars (`เหล็กฝากคานชั้น 2`, 90° `12d` hook + `>= 500 mm` lap)**.
  - Bumped `v10.89` → `v10.90` (`schemaVersion: 182`), synced `index.html` ↔ `RC_Plan_Pro_v10.90.html`, removed `RC_Plan_Pro_v10.89.html`, updated `sw.js` (`rc-plan-pro-v10.90`), `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks (`20/20` balanced, `0` ES modules), `cmp -s index.html RC_Plan_Pro_v10.90.html`, `git diff core/rc-design.js` empty.
  - Playwright (`task-1646` & `task-1661`): `auditPassed = 4/4`, `boqRebar = 6,684.578 kg` / `boqConc = 65.499 m³` (`0.00` diff), `slabBeamHooks = 1,088` (cast-in-place) / `1,040` (with precast `PS` test), `stairRebarSegments = 230`, `badCoords = 0`, `instancedMeshes = 7` (`<= 7`), Mobile `390×844` `0` overflow (`390 === 390`), `0` console/page errors.
  - Visually confirmed via `v1090_slab_beam_closeup.png` and `v1090_stair_st01_closeup.png`.

## 2026-12-31 — 3D Rebar Joint Detailing Round 4 Refinement: Exterior vs Continuous Slab Edges, PS Dowels & ST-01 Section A-A Blueprint (`v10.91`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`render/rebar-3d.js`, `sw.js`, `index.html`, `RC_Plan_Pro_v10.91.html`, `manifest.json`, `render/svg-sheet.js`):**
  - **Cast-in-Place Slab–Beam (`1W`/`2W`):** Added dynamic short-span vs. long-span layer offset (`shortIsX = w <= l`: short-span on outer face, long-span offset inward by `~barDia`) and `slabGridSet` interior/continuous vs. exterior/discontinuous edge detection (`42` continuous edges run straight across beams; `416` exterior hooks bend 90° `12d` UP/DOWN strictly inside beam far-side cover).
  - **Precast Slab (`PS`/`SP`):** Added `RB9@0.45 m` anti-crack starter dowels (`เหล็กเสียบ/หนวดกุ้ง`) anchored inside beam top and extending `500 mm` into the `50 mm` topping, plus lightweight `@250 mm` topping wiremesh using the existing `'slab'` `InstancedMesh` bucket.
  - **3D Staircase (`ST-01` Section A-A Blueprint):** Enforced `20 mm` cover (`waist = 160 mm` default), added **90° DOWN (`12d`)** top hook + **90° UP (`12d`)** bottom hook at the lower `±0.00 m` beam, moved outer Landing Beam `LB` to `zLandEnd` with 90° `12d` hooks for both top/bottom landing bars, modeled exact **crossed scissor bars (`เหล็กไขว้`)** at the `+1.60 m` re-entrant corner (`8` scissor pairs), added both top & bottom **starter bars (`เหล็กฝากคานชั้น 2`, `16` bars)** at `+3.20 m` with 90° `12d` hooks and `580 mm` (`>= 500 mm`) slope overlap, and upgraded transverse `RB9@0.15 m` distribution bars along both flights and landing.
  - **Exploded Mode Safety:** Stair elevation computes `yTop = yBase + floorH` from `yBase = _r3dGetLevelZ(fl)` so stair cages stay cleanly attached to their floor level.
  - Bumped `v10.90` → `v10.91` (`schemaVersion: 183`), synced `index.html` ↔ `RC_Plan_Pro_v10.91.html`, removed `RC_Plan_Pro_v10.90.html`, updated `sw.js` (`rc-plan-pro-v10.91`), `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks (`20/20` balanced, `0` ES modules), `cmp -s index.html RC_Plan_Pro_v10.91.html`, `git diff core/rc-design.js` empty.
  - Playwright (`task-1692`, `1280×800` + `390×844`): `auditPassed = 4/4`, `boqRebar = 6,684.578 kg` / `boqConc = 65.499 m³` (`0.00` diff), `slabBeamHooks = 416`, `slabContinuousEdges = 42`, `psDowels = 14`, `stairRebarSegments = 302`, `stairScissorPairs = 8`, `stairStarterCount = 16`, `instancedMeshes = 7` (`<= 7`), Mobile `390×844` `0` overflow (`390 === 390`), `0` console/page errors.
  - Visually confirmed via `v1091_slab_beam_ext_closeup.png` and `v1091_stair_st01_scissor_starter_closeup.png`.

## 2026-12-31 — BIM Phase 2: 2D Roof Framing Plan SVG A3 Sheet (`v10.92`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`render/roof-plan-2d.js`, `index.html`, `RC_Plan_Pro_v10.92.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  - Created classic global script `render/roof-plan-2d.js` (precached in `sw.js` `rc-plan-pro-v10.92`):
    - `renderRoofPlan2DSVG(options)` renders a print-ready A3 landscape CAD-style SVG (`viewBox="0 0 1190 842"`) driven directly by `calculateRoofSteelModel()` (100% synced with 3D `roofSteelGroup` & Roof QTO across `gable`, `hip`, and `monopitch`).
    - Renders grid lines & bubbles (`A, B, C...` / `1, 2, 3...`), bay & overall dimensions, outer eave dashed perimeter with 4-side overhang dimensions, ring beam outline & elevation, distinct member weights (`2×C` double-line ridge, hip rafters, rafters, toggleable purlins, `☒` king post markers), down-slope `SLOPE <pitch>°` arrows, non-overlapping representative leader callouts, Legend, compact Roof QTO panel, `NOT FOR ISSUE` notes, and standard CAD Title Block (`S-RF01`).
    - Modal controller (`openRoofPlan2DModal`, `rp2dSetRoofType`, `rp2dRender`, `rp2dExportSVG`, `rp2dPrintSVG`, `rp2dJumpToEditSections`).
  - Wired `#rp2d-modal`, `#rp2d-nav-btn` under `📐 แบบขยาย`, and `#rs-btn-plan2d` inside `#rs-modal` header in `index.html`.
  - Bumped `v10.91` → `v10.92` (`schemaVersion: 184`), synced `index.html` ↔ `RC_Plan_Pro_v10.92.html`, removed `RC_Plan_Pro_v10.91.html`, updated `sw.js`, `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks (`21/21` balanced, `0` ES modules), `cmp -s index.html RC_Plan_Pro_v10.92.html`, `git diff core/rc-design.js` empty.
  - Playwright (`1280×800` + `390×844`): `auditPassed = 4/4`, `boqRebar = 6,684.578 kg` / `boqConc = 65.499 m³` (`0.00` diff), `gable` (`18` purlins / `0` when toggled OFF, `26` rafters, `2` ridge lines, `4` king posts, `2` slopes), square `hip` (`4` hips, `4` slopes), rectangular `12×8 m` `hip` (`2` central ridge lines, `4` hips, `38` rafters, `28` purlins, `4` slopes), `monopitch` (`1` slope), `0` `NaN`/`Infinity`, Mobile `390×844` `0` overflow (`390 === 390`), `0` console/page errors (fixed SVG `height="auto"` attribute → CSS style).
  - Visually confirmed via `v1092_roof_plan_2d_gable.png`, `v1092_roof_plan_2d_hip_rect.png`, and `v1092_roof_plan_2d_mobile.png`.

## 2026-12-31 — Column-Head Steel Base Plates & Embedded J-Bolts (`v10.93`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 & `core/roof-steel.js` QTO untouched, `0.00` diff; no ES modules).
- **Changes (`render/rebar-3d.js`, `index.html`, `RC_Plan_Pro_v10.93.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  - Added `collectRoofBasePlates3D(model)` and `_r3dBuildRoofConnectionsGroup(THREE, model)` in `render/rebar-3d.js` using 3 `THREE.InstancedMesh` batches (`r3d_roofBasePlates`, `r3d_roofAnchorBolts`, `r3d_roofAnchorNuts`) grouped inside `roofConnectionsGroup` under `roofSteelGroup`.
  - Places a dark metallic steel base plate (`#334155`) matched **1:1 to each top-floor column's actual cross-section (`col.b × col.h × 10 mm`)** flush on the column concrete top (`yBottom = ringBeamEl`, `yTop = ringBeamEl + 0.010`), lifting the blue steel roof framing flush onto the plate top (`+10 mm`, zero Z-fighting/clipping), valid for both `RC (RB1)` and `Steel (2×C / Box)` ring beam modes.
  - Adds **4 embedded Ø12 mm J-bolt anchor legs** per plate (`35–40 mm` inset from corners, `220 mm` embedded downward inside the stirrup cage with `50 mm` 90° inward bottom hooks + top bolt nuts).
  - Toggling **`🏠 หลังคา`** shows/hides the steel roof and base plates together and disposes GPU resources cleanly via `disposeRoofSteelThreeGroup`.
  - Bumped `v10.92` → `v10.93` (`schemaVersion: 185`), synced `index.html` ↔ `RC_Plan_Pro_v10.93.html`, removed `RC_Plan_Pro_v10.92.html`, updated `sw.js` (`rc-plan-pro-v10.93`), `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks (`21/21` balanced, `0` ES modules), `cmp -s index.html RC_Plan_Pro_v10.93.html`, `git diff core/rc-design.js core/roof-steel.js` empty.
  - Playwright (`task-1792`, `1280×800` + `390×844`): `auditPassed = 4/4`, `boqRebar = 6,684.578 kg` / `boqConc = 65.499 m³` / `roofQtoKg = 1,692.54 kg` (`0.00` diff), `plateCount = 16`, `boltCount = 64`, `samplePlate = 0.20 × 0.20 × 0.01 m @ [6.40, 6.41]`, `hasConnGroup = true`, Mobile `390×844` `0` overflow (`390 === 390`), `0` console/page errors.
  - Visually confirmed via `v1093_colhead_baseplate_closeup.png`.

## 2026-12-31 — Base Plates (b × h × 9 mm) & J-Bolts (Ø12 × 0.30 m) in Standalone Roof QTO, CSV & S-RF01 (`v10.94`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`core/roof-steel.js`, `render/roof-plan-2d.js`, `index.html`, `RC_Plan_Pro_v10.94.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  - Added automatic top-floor column-head **Base Plate (`role: 'basePlate'`)** grouping by actual `b × h` cross-section using exact formula `b × h × 0.009 × 7,850 kg/m³` (e.g., `200×200×9 mm = 2.826 kg/แผ่น`, `250×250×9 mm = 4.416 kg/แผ่น`).
  - Added **J-Bolt Anchor (`role: 'anchorBolt'`)** row counted at `4 ตัว/ต้น` (`1 ชุด/ต้น`) using `Ø12 mm × 0.30 m` (`0.888 × 0.30 = 0.2664 kg/ตัว`).
  - Flagged both hardware rows (`isHardware: true`) so their weights add cleanly into `qto.grandWeightKg` while `qto.grandStockBars6m` remains strictly 6.0 m structural steel bars (`95 เส้น` on Gable — never polluted by plates/bolts).
  - Updated `#rs-qto-tbody`, `#rs-qto-tfoot` (with theme-safe `bg-sky-500/10` contrast for Light & Dark), `exportRoofSteelQtoCSV()`, and `S-RF01` 2D Roof Plan compact QTO table (`render/roof-plan-2d.js`).
  - Bumped `v10.93` → `v10.94` (`schemaVersion: 186`), synced `index.html` ↔ `RC_Plan_Pro_v10.94.html`, removed `RC_Plan_Pro_v10.93.html`, updated `sw.js` (`rc-plan-pro-v10.94`), `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks (`21/21` balanced, `0` ES modules), `cmp -s index.html RC_Plan_Pro_v10.94.html`, `git diff core/rc-design.js` empty.
  - Playwright (`1280×800` + `390×844`): `auditPassed = 4/4`, `boqRebar = 6,684.578 kg` / `boqConc = 65.499 m³` (`0.00` diff), textbook preset (`12` × `PL 200×200×9 มม.` = `33.912 kg` + `4` × `PL 250×250×9 มม.` = `17.663 kg` + `64 ตัว (16 ชุด)` J-Bolt = `17.050 kg`, `grandStockBars6m = 95 เส้น`, `grandWeightKg = 1,761.16 kg`), real CSV download verified, Mobile `390×844` `0` overflow (`390 === 390`), `0` console/page errors.
  - Visually confirmed via `v1094_roof_qto_plates_bolts.png` and `v1094_roof_plan_2d_qto.png`.

## 2026-12-31 — Roof QTO Connections Section (`qto.connections`), Subtotals & RFC-Escaped CSV (`v10.95`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`core/roof-steel.js`, `render/roof-plan-2d.js`, `index.html`, `RC_Plan_Pro_v10.95.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  - Separated hardware items into `qto.connections` alongside `qto.rows`, exposing `qto.framingWeightKg`, `qto.connectionsWeightKg`, and `qto.grandWeightKg = framingWeightKg + connectionsWeightKg` with `lengthM: null` and `stockBars6m: null` (`—` in 6 m column).
  - Upgraded `#rs-modal` QTO table with dedicated section divider **`อุปกรณ์ยึดเหนี่ยว (เพลทหัวเสา & J-Bolt)`**, subtotals (`รวมโครงเหล็ก (Framing)` & `รวมเพลทและ J-Bolt (Connections)`), `รวมน้ำหนักสุทธิ (Grand Total)`, and steel density note (`7,850 กก./ลบ.ม.`).
  - Upgraded `exportRoofSteelQtoCSV()` with UTF-8 BOM (`\uFEFF`), proper field escaping (`_rsCsvCell`), `—` in 6 m bar column on connection rows, and matching subtotals/grand total.
  - Updated `render/roof-plan-2d.js` to read both `qto.rows` and `qto.connections` cleanly with zero `NaN`.
  - Bumped `v10.94` → `v10.95` (`schemaVersion: 187`), synced `index.html` ↔ `RC_Plan_Pro_v10.95.html`, removed `RC_Plan_Pro_v10.94.html`, updated `sw.js` (`rc-plan-pro-v10.95`), `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks (`21/21` balanced, `0` ES modules), `cmp -s index.html RC_Plan_Pro_v10.95.html`, `git diff core/rc-design.js` empty.
  - Playwright (`1280×800` + `390×844`): `auditPassed = 4/4`, `boqRebar = 6,684.578 kg` / `boqConc = 65.499 m³` (`0.00` diff), `totalPlatesQTO = 16 === totalPlates3D = 16`, `p200UnitKg = 2.826` (`±0.001`), `totalBolts = 64 (4×16)`, `framingKg (1692.54) + connsKg (68.62) === grandKg (1761.16)`, `svg2dHasNaN = false`, CSV UTF-8 BOM + escaped fields + `0` `NaN`/`undefined`, Mobile `390×844` `0` overflow (`390 === 390`), `0` console/page errors.
  - Visually confirmed via `v1095_qto_desktop.png` and `v1095_qto_mobile.png`.

## 2026-12-31 — Inset Base Plate Mode (col − 50 mm), Thickness Selector & 3D Non-Shrink Grout Pad (`v10.96`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`core/roof-steel.js`, `render/rebar-3d.js`, `index.html`, `RC_Plan_Pro_v10.96.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  - Added `#rs-plate-mode` (`inset` default: `เล็กกว่าหน้าเสา (เผื่อกรอก Grout)` = `max(100 mm, col - 50 mm)` vs `full`: `เท่าขนาดหน้าเสา (b × h)`) and `#rs-plate-thick` (`6 / 9 / 12 มม.`, default `9 มม.`) in `#rs-modal` synced via `roofSteelState` and shared `computeBasePlateDims(colWM, colDM, mode)`.
  - Added **25 mm Non-Shrink Grout pad (`r3d_roofGroutPads` `InstancedMesh`, `#cbd5e1`)** in `render/rebar-3d.js` between the RC column concrete top and the inset steel base plate (matching full `col.b × col.h` footprint), dynamically inset the 4 J-bolts `25–30 mm` inside the smaller plate, and lifted `roofSteelGroup` flush by `groutThickM + plateThickM`.
  - Updated Standalone Roof QTO & Export CSV with dynamic plate sizes/weights (`PL 150×150×9 มม.` = `1.5896 kg/แผ่น` for `200×200` column, `PL 200×200×9 มม.` = `2.8260 kg/แผ่น` for `250×250` column) and added the Non-Shrink Grout `20–25 มม.` recommendation note.
  - Bumped `v10.95` → `v10.96` (`schemaVersion: 188`), synced `index.html` ↔ `RC_Plan_Pro_v10.96.html`, removed `RC_Plan_Pro_v10.95.html`, updated `sw.js` (`rc-plan-pro-v10.96`), `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks (`21/21` balanced, `0` ES modules), `cmp -s index.html RC_Plan_Pro_v10.96.html`, `git diff core/rc-design.js` empty.
  - Playwright (`task-1902`, `1280×800` + `390×844`): `auditPassed = 4/4`, `boqRebar = 6,684.578 kg` / `boqConc = 65.499 m³` (`0.00` diff), `inset 9mm` → `PL 150×150×9 มม.` (`12 แผ่น`, `1.5896 kg/แผ่น`) + `PL 200×200×9 มม.` (`4 แผ่น`), `clampMin100 = true`, `full 12mm` → `PL 200×200×12 มม.` (`3.768 kg/แผ่น`), `hasGroutPad = true` (`groutThickM = 0.025`), Mobile `390×844` `0` overflow (`390 === 390`), `0` console/page errors.
  - Visually confirmed via `v1096_qto_inset_grout.png` and `v1096_3d_inset_grout_closeup.png`.

## 2026-12-31 — Crisp 3D Edge Outlines on Non-Shrink Grout Pads & Base Plates + Live Inset/Full Switch Verification (`v10.97`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`render/rebar-3d.js`, `core/roof-steel.js`, `index.html`, `RC_Plan_Pro_v10.97.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  - Added single-draw-call batched `THREE.LineSegments` edge outlines (`r3d_roofGroutEdges` `#475569` and `r3d_roofPlateEdges` `#0f172a`) inside `roofConnectionsGroup` so the `25 mm` Non-Shrink Grout perimeter lip and inset steel plate read sharply in both Light and Dark themes (even when transparent concrete is OFF).
  - Aligned QTO footer & CSV Non-Shrink Grout note wording to exact `หนา 25 มม.`.
  - Bumped `v10.96` → `v10.97` (`schemaVersion: 189`), synced `index.html` ↔ `RC_Plan_Pro_v10.97.html`, removed `RC_Plan_Pro_v10.96.html`, updated `sw.js` (`rc-plan-pro-v10.97`), `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks (`21/21` balanced, `0` ES modules), `cmp -s index.html RC_Plan_Pro_v10.97.html`, `git diff core/rc-design.js` empty.
  - Playwright (`task-1929`, `1280×800` + `390×844`): `auditPassed = 4/4`, `boqRebar = 6,684.578 kg` / `boqConc = 65.499 m³` (`0.00` diff), `p150UnitKg = 1.5896`, `insetNames` contains `r3d_roofGroutPads`, `r3d_roofGroutEdges`, `r3d_roofBasePlates`, `r3d_roofPlateEdges`, `r3d_roofAnchorBolts`, `r3d_roofAnchorNuts`; live switch to `full` sets `fullPlateW = 0.20` and `hasGroutInFull = false`; `r3dToggleRoofSteel(false/true)` hides/shows all together (`visOff = false`, `visOn = true`); Mobile `390×844` `0` overflow (`390 === 390`), `0` console/page errors.
  - Visually confirmed via `v1097_3d_grout_edges_closeup.png`.

## 2026-12-31 — BIM Phase 3: Steel Roof Framing Calculation Sheet A4 (5 Sections, EIT / AISC LRFD) (`v10.98`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`core/roof-steel-calc.js`, `index.html`, `RC_Plan_Pro_v10.98.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  - Created classic global script `core/roof-steel-calc.js` (precached in `sw.js` `rc-plan-pro-v10.98`) synced directly with `calculateRoofSteelModel()`:
    1. **Design Criteria & Loads:** SS400 (`Fy = 2,400 ksc`, `E = 2.04×10⁶ ksc`), live `fc'` from `getActiveFcKsc()`, DL (active roofing preset + self-weight + editable ceiling/MEP), editable LL (`30 kg/m²`) & WL (`50 kg/m²`), EIT LRFD load combos (`1.4DL+1.7LL`, `0.75(1.4DL+1.7LL+1.7WL)`, wind uplift).
    2. **Purlin (Biaxial Bending):** `w_x = w cosθ`, `w_y = w sinθ`, `Mux/φMnx + Muy/φMny <= 1.0`, shear, and deflection `<= L/180`.
    3. **Rafter / Ridge / Hip Rafter:** Flexure (`Mu <= φMn`), Shear (`Vu <= φVn`), Deflection (`<= L/240`), D/C ratio, and honest `PASS`/`FAIL` badges.
    4. **King Post & Tie Beam:** Compression slenderness (`KL/r <= 200`), AISC LRFD `Fcr` buckling (`Pu <= φcPn`), and Tie tension (`Tu <= φtPn`).
    5. **Column-Head Base Plate, 4×J-Bolt & Fillet Weld:** Concrete bearing stress (`fpu <= φc·0.85fc'√(A2/A1)` reading live `inset` `150×150` vs `full` `200×200`), min plate thickness `t_req` vs selected `6/9/12 mm`, 4×J-Bolt `Ø12` uplift/shear, and `4 mm` E60XX fillet weld check, plus explicit Gross Section (non-AISI S100 cold-formed) & `NOT FOR ISSUE` disclaimer.
  - Wired `#rscalc-modal`, `#rs-btn-calc` (`📄 รายการคำนวณ (A4)`), and `#rscalc-nav-btn` under `📐 แบบขยาย` in `index.html`.
  - Bumped `v10.97` → `v10.98` (`schemaVersion: 190`), synced `index.html` ↔ `RC_Plan_Pro_v10.98.html`, removed `RC_Plan_Pro_v10.97.html`, updated `sw.js`, `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks (`22/22` balanced, `0` ES modules), `cmp -s index.html RC_Plan_Pro_v10.98.html`, `git diff core/rc-design.js` empty.
  - Playwright (`1280×800` + `390×844`): `auditPassed = 4/4`, `boqRebar = 6,684.578 kg` / `boqConc = 65.499 m³` (`0.00` diff); Roof Calc Sheet renders all 5 sections (`purlinDC = 0.48`, `ridgeDC = 0.756`, `kpCompDC = 0.318`, `plateInsetFpu = 8.41 ksc` vs `plateFullFpu = 4.73 ksc`, `tReqMm = 4.85 mm <= 9 mm`, `boltTDC = 0.07`, `weldDC = 0.047`, `0` `NaN`/`undefined`, `Gross Section` & `NOT FOR ISSUE` present); existing RC Calculation Report (`#report-modal`) verified healthy (`84,548` chars, `0` `NaN`/`undefined`); Mobile `390×844` `0` overflow (`390 === 390`), `0` console/page errors.
  - Visually confirmed via `v1098_roof_calc_desktop.png` and `v1098_roof_calc_mobile.png`.

## 2026-12-31 — ROOF_STEEL_CATALOG Section Properties, `#rcalc-modal` & Live Load/Plate Sensitivity (`v10.99`)
- **Status:** Completed (`calculateBOQ()` / ปร.4 / ปร.5 untouched, `0.00` diff; no ES modules).
- **Changes (`core/roof-steel.js`, `core/roof-steel-calc.js`, `index.html`, `RC_Plan_Pro_v10.99.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  - Attached standard thin-walled gross section properties (`A, Ix, Iy, Sx, Sy, Zx, Zy, rx, ry, Aw, xc`) directly onto every entry of `ROOF_STEEL_CATALOG` in `core/roof-steel.js`.
  - Refined `calculateRoofSteelDesign()` in `core/roof-steel-calc.js` to skip `ridge` when absent (e.g., square pyramid hip roof), expose `dcRatio` and `status` (`PASS`/`FAIL`) on every check, align modal ID to `#rcalc-modal`, add explicit `🔄 คำนวณใหม่` button + `🖨️ พิมพ์ / บันทึก PDF (A4)` (`@page { size: A4 portrait; margin: 12mm; }`), and use exact preliminary Gross Section / Cold-Formed AISI S100 disclaimer text.
  - Bumped `v10.98` → `v10.99` (`schemaVersion: 191`), synced `index.html` ↔ `RC_Plan_Pro_v10.99.html`, removed `RC_Plan_Pro_v10.98.html`, updated `sw.js` (`rc-plan-pro-v10.99`), `manifest.json`, `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` checks (`22/22` balanced, `0` ES modules), `cmp -s index.html RC_Plan_Pro_v10.99.html`, `git diff core/rc-design.js` empty.
  - Playwright (`1280×800` + `390×844`): `auditPassed = 4/4`, `boqRebar = 6,684.578 kg` / `boqConc = 65.499 m³` (`0.00` diff), `catalogHasProps = true`, `modalOpen = true`, `hasBadTokens = false`, `dcPlate6mm = 0.809` vs `dcPlate12mm = 0.404`, `fpuInset = 8.41 ksc` vs `fpuFull = 4.73 ksc`, `sqHipRidgeNull = true`, `purlinDCBase = 0.48` → `purlinDCHeavy = 1.032` (`LL=80, WL=120`), `hasExactDisclaimer = true`, Mobile `390×844` `0` overflow (`390 === 390`), `0` console/page errors.
  - Visually confirmed via `v1099_rcalc_desktop.png` and `v1099_rcalc_mobile.png`.

## Post-Mortem Template (Append On Real Bugs)
- **Date:** YYYY-MM-DD
- **Scope / File:**
- **Symptom:**
- **Root Cause:**
- **Fix:**
- **Verified By:** (command / visual check)

## v11.00 (schemaVersion: 192) — 3D Steel Roof Framing Soffit Seating & Zero-Clipping Alignment
- **Problem:** In `v10.97`, sloped blue steel roof framing members (`rafter`, `hip`, `ringBeam`, `tieBeam`) were positioned by centerline instead of bottom soffit and lacked slope-thickness (`h / (2 cos θ)`) + outer-edge clearance (`halfSupport · tan θ`), causing rafters to pierce straight through the column-head steel base plates (`150×150×9 mm`) and `25 mm` Non-Shrink Grout pads.
- **Fixes (`core/roof-steel.js` & `render/rebar-3d.js`):**
  - Replaced `quat.setFromUnitVectors(upVec, dir)` in `buildRoofSteelThreeGroup()` with an exact right-handed basis `makeBasis(side, dir, normalUp)` so local `Z` (`hM`) is always vertical/slope-normal depth and local `X` (`bM`) is always horizontal transverse width, storing `{ roofRole, secCode, bM, hM, lenM, isVertical }` in `mesh.userData`.
  - Separated `roofFramingGroup` from `roofConnectionsGroup` inside `roofSteelGroup` so lifting roof framing never shifts grout pads, base plates, or J-bolts.
  - Seated horizontal `ringBeam` and tie beams (`kingPost` non-vertical) flush on `y_plate_top = ringBeamEl + totalPlateLift` by their bottom soffit (`box.min.y === y_plate_top`).
  - Lifted sloped `rafter`, `ridge`, `purlin`, and `hip` members by `liftSloped = totalPlateLift + hRing + (hRafter / 2) / cos(θ) + halfSupport · tan(θ)` (plus extra hip depth if `hHip > hRafter`), and stretched vertical king posts cleanly from tie beam top to lifted ridge soffit.
- **Verification:**
  - `node --check sw.js core/*.js render/*.js` + 22/22 balanced `<script>` tags, `0` ES modules, `cmp -s index.html RC_Plan_Pro_v11.00.html` pass.
  - `runInternalSelfAudit()` = `4/4`, `calculateBOQ()` = `6,684.578 kg` / `65.499 m³` (`0.00` diff), Roof QTO unchanged (`1,692.54 kg` framing / `1,739.97 kg` grand total).
  - Programmatic 3D soffit-plane & bounding-box check across 6 combinations (`gable`/`hip`/`monopitch` × `rc`/`steel_2c` × `inset 9mm`/`full 12mm`) passed with `0` penetration violations (`minRingY = 6.434`, `minTieY = 6.434`, `minRafterSoffitOverPlate >= 6.449 >= yPlateTop = 6.434`).
  - Visual close-up inspection (`v1100_3d_roof_seated_closeup.png`, `v1100_3d_roof_steel_ring_closeup.png`) confirmed zero clipping and clean vertical stacking; mobile `390×844` `0` overflow, `0` console/page errors.

## v11.01 (schemaVersion: 193) — True 3D Filleted Rebar & 135° Rounded Stirrups (`CircularArcCurve3` + Adaptive Tube `InstancedMesh`)
- **Geometry Engine (`render/rebar-3d.js`):**
  - Added `CircularArcCurve3 extends THREE.Curve` (true 3D circular arc interpolation with orthonormal `(u, v)` basis and `sweep` angle) and `buildFilletedPath(rawPoints, bendRadius)` (`THREE.CurvePath` combining `LineCurve3` + `CircularArcCurve3` with tangent clamping `tanDist <= 0.45 * min(len1, len2)`).
  - Built `_r3dBuildAdaptiveTubeGeo(path, radius, radialSegs, arcSegs)` packing exact smooth circular segments (`4–6` segs) into every `CircularArcCurve3` while using `1` segment per straight `LineCurve3` (preventing diagonal chord-cutting on long beams while keeping triangle count lightweight on mobile).
  - **Rounded 135° Stirrups:** Built closed stirrups with 4 rounded corners (`R = max(0.015, 2.5d)`), alternating 135° seismic hooks (`tail >= max(6d, 75 mm)`), and `±0.65d` longitudinal offset at the overlap corner for zero Z-fighting. Cached `1` geometry per unique `(w, h, d)` and rendered **2,607 stirrups in 8 `InstancedMesh` draw calls**.
  - **Filleted Bent Rebars & Beam-End 90° Hooks:** Routed primary/secondary beam hooked bars, column cranked/roof-hooked bars, pedestal dowels, and ST-01 stair bars through `buildFilletedPath` with EIT/ACI centerline bend radius `(d <= 16 mm ? 3.5 : 4.5) * d`, cached via `InstancedMesh` (**488 bent bars in 69 `InstancedMesh` draw calls**). Clamped beam-end 90° hook leg `hk = min(12d + R, innerH / 2 - 0.015)` to maintain a crisp **`30 mm` vertical gap** between opposing top/bottom hook tips with zero cover violation.
  - Preserved SketchUp `.rb` (`14,054` expanded segments) and `.glb` export compatibility via `_r3dExpandAllSegments(data)`.
- **Verification:**
  - `node --check sw.js core/*.js render/*.js`, `22/22` balanced `<script>` tags, `0` ES modules, `cmp -s index.html RC_Plan_Pro_v11.01.html` pass.
  - `runInternalSelfAudit()` = `4/4`, `calculateBOQ()` = `6,684.578 kg` / `65.499 m³` (`0.00` diff), Roof QTO unchanged (`1,692.54 kg` framing / `1,739.97 kg` grand total).
  - `CircularArcCurve3` unit test `maxRadiusErr = 0.000000`, `52` beam-end hook pairs verified `minVerticalTipGapMm = 30.0 mm`, `0` plain rebar meshes, mobile `390×844` `0` overflow, `0` console/page errors.
  - Visual close-up inspection (`v1101_beam_end_fillet_closeup.png`, `v1101_beam_end_oblique_closeup.png`) confirmed razor-sharp 90° circular beam-end hooks, clean 30 mm tip gap, and zero-Z-fighting 135° stirrups.

## v11.02 (schemaVersion: 194) — Client-Side ASCII DXF 2D Underlay (`core/dxf-underlay.js`, `#dxf-panel`) & `.gitignore`
- **Repository Hygiene (`.gitignore`):**
  - Added `.gitignore` ignoring `tmp_cad/`, `*.dwg`, `*.dxf`, and local Playwright/debug/OS artifacts so raw CAD scratch files never leak into Git.
- **ASCII DXF Underlay Engine (`core/dxf-underlay.js`, Classic `<script>`, precached in `sw.js`):**
  - Implemented `parseDxfAscii(text)` supporting `\r\n` and `\n`, immediately rejecting `"AutoCAD Binary DXF"` with a clear Thai message.
  - Parses `$INSUNITS` (`in/ft/mm/cm/m`, fallback `mm = 0.001`), `TABLES/LAYER` ACI colors, and `ENTITIES`: `LINE`, `LWPOLYLINE`, `POLYLINE`/`VERTEX`/`SEQEND`, `CIRCLE`, `ARC`, `TEXT`/`MTEXT` (stripping MTEXT formatting codes & escaping all strings on render). Counts `INSERT` blocks and surfaces a non-blocking Thai `Explode (X)` hint.
  - Computes `bounds` (`minX, minY, maxX, maxY, width, height`) and per-layer counts/colors/visibility; keeps `dxfUnderlayState` in memory only (zero `localStorage` persistence).
- **2D Underlay Renderer & `#dxf-panel` (`index.html`):**
  - Hooked `drawDxfUnderlay2D(ctx, ox, oy, scale)` at the top of `renderPlanContent()` strictly underneath grid, footings, columns, beams, slabs, and dimensions.
  - Added `📐 นำเข้า DXF` button in `#cad-overlay-bar`, `#dxf-drag-overlay` (`pointer-events: none` when `moveMode` is OFF), and mobile-safe `#dxf-panel` with dropzone/picker, file/entity/size readout, hide/remove, opacity slider (default `35%`), text toggle, unit & custom scale, `✋ ลากย้ายจุดอ้างอิง`, `X / Y / หมุน (°)`, `🎯 ชิดมุม (0,0)`, `📍 รีเซ็ตตำแหน่ง`, and scrollable layer toggles (`เปิดทั้งหมด` / `ปิดทั้งหมด`).
- **Verification:**
  - `git check-ignore` confirmed `tmp_cad/test.dwg` and `tmp_cad/output/test.dxf` are ignored.
  - `node --check sw.js core/*.js render/*.js`, `23/23` balanced `<script>` tags, `0` ES modules, `cmp -s index.html RC_Plan_Pro_v11.02.html` pass.
  - `runInternalSelfAudit()` = `4/4`, `calculateBOQ()` = `6,684.578 kg` / `65.499 m³` (`0.00` diff before/after DXF load).
  - Playwright (`1280×800` + `390×844`) verified Binary DXF rejection, synthetic 2-layer ASCII DXF (`LINE`, `LWPOLYLINE`, `CIRCLE`, `ARC`, `TEXT` with XSS payload, `MTEXT`, 2 `INSERT`s), `🎯 ชิดมุม (0,0)` (`-500, 311.5`), layer toggle, `moveMode` `pointer-events`, zero `localStorage` leak, `0` mobile overflow (`390 === 390`), and `0` console/page errors.

## v11.03 (schemaVersion: 195) — Lightweight DXF Snap (End + Mid Only) & Large-File Guard (`> 5,000` Segments)
- **DXF Snap Engine (`core/dxf-underlay.js`, Classic `<script>`):**
  - Added `getVisibleSnapPoints(transform)` collecting deduplicated endpoints and segment midpoints from **visible layers only** (honoring scale, rotation, `offsetX`, `offsetY`, and `(0,0)` anchor) with an in-memory cache (never persisted to `localStorage`).
  - Added `findDxfSnap(worldX, worldY, tolWorld)` with strict priority **`end > mid`**; default **OFF** (`snapEnabled: false`).
  - Added large-file protection (`MAX_SNAP_SEGMENTS = 5000`): when visible segments exceed `5,000`, snap pauses automatically (`snapPausedLarge = true`) and displays a short Thai notice in `#dxf-snap-notice` advising the user to hide unused layers; turning off heavy layers resumes snap automatically.
  - Added `dxfUpdateHoverSnap(...)` and `drawDxfSnapMarker2D(...)` drawing a crisp square (`END`) or triangle (`MID`) marker on the 2D canvas.
- **UI & 2D Integration (`index.html`, `sw.js`):**
  - Added `🧲 Snap DXF: ปิด (End / Mid)` toggle (`#dxf-btn-snap-toggle`) and `#dxf-snap-notice` inside `#dxf-panel`.
  - Hooked hover snap into `pointermove` and `drawDxfSnapMarker2D` into `renderPlanContent`; kept `pointer-events: none` on `#dxf-drag-overlay` when `moveMode` is OFF.
  - Bumped `sw.js` cache key to `rc-plan-pro-v11.03` and synced `index.html` byte-for-byte with `RC_Plan_Pro_v11.03.html`.
- **Verification:**
  - `node --check sw.js core/*.js render/*.js`, `23/23` balanced `<script>` tags, `0` ES modules, `cmp -s index.html RC_Plan_Pro_v11.03.html` pass.
  - `runInternalSelfAudit()` = `4/4`, `calculateBOQ()` = `6,684.578 kg` / `65.499 m³` (`0.00` diff).
  - Playwright (`1280×800` + `390×844`) verified default OFF, `end > mid` priority, layer-hide snap removal, **21,600-entity** heavy DXF auto-pause (`0.30 ms` for 200 hover queries — zero lag) & auto-resume after hiding heavy layer, zero `localStorage` snap persistence, `0` mobile overflow (`390 === 390`), and `0` console/page errors.

## v11.04 (schemaVersion: 196) — 3D Special/Extra Rebar 90° Filleted Hooks & Non-Intersecting Beam-Column Joint Corridors
- **3D Rebar Joint Clearance (`render/rebar-3d.js`):**
  - **Special / Extra Top Bars (`ex`):** Replaced un-hooked straight cylinders with continuous filleted `pushBentBar` paths having explicit EIT/ACI bend radius (`(d <= 16 mm ? 3.5 : 4.5) * d`) + 90° downward straight hook extensions (`12d + R`, clamped above bottom hook tips with `15 mm` clearance) across all `144` terminating special top bars.
  - **Plane / Cover Axis Separation:** Dropped `ex` cleanly below both red `beamX` and orange `beamY` main top layers (`yExDrop`), tucked `ex` laterally inside `halfCoreW` (`exHalfW = halfCoreW - dEx - 6 mm`), and stepped its hook leg `dTop + 8 mm` inside the main bar hook plane.
  - **Red `beamX` vs Orange `beamY` vs Green Column Separation:** Increased orthogonal `layerDropY` (`>= d + 10 mm`) and separated `beamY` (orange) terminating hooks `32 mm` inward from `beamX` (red) hooks (`extX = colHalf - 0.054`, `extY = extX - 0.032`) so red and orange vertical hook legs never Z-fight or intersect green column corner bars.
- **Verification:**
  - `node --check sw.js core/*.js render/*.js`, `23/23` balanced `<script>` tags, `0` ES modules, `cmp -s index.html RC_Plan_Pro_v11.04.html` pass.
  - `runInternalSelfAudit()` = `4/4`, `calculateBOQ()` = `6,684.578 kg` / `65.499 m³` (`0.00` diff).
  - Programmatic 3D corner-joint clearance check confirmed `minRedOrangeDistMm = 17.2 mm` (`> 16.0 mm` DB16 diameter = zero contact/overlap) and `144` hooked special top bars; visual close-ups (`v1104_joint_red_orange_clear.png`, `v1104_joint_side_clear.png`) verified crisp bend extensions & zero red/orange/green overlap; mobile `390×844` `0` overflow, `0` console/page errors.

## v11.05 (schemaVersion: 197) — Full `12d` Staggered Beam-Column Joint Hooks & Column-Bar Inner-Face Clearance
- **3D Rebar Joint Detailing (`render/rebar-3d.js`):**
  - Extracted `computeSpecialRebar3DParams({ coverM, stirrupDiaM, specDiaM, mainDiaM, rInM, hookMult, gapM })` computing `rCL = rInM + specDiaM / 2`, `hookLen = max(12d, 120 mm)`, `innerOffset`, and `stackedOffset`.
  - **Eliminated awkward mid-column broken-bar gap:** Replaced short mid-depth hooks with full `12d + rCL` (`248 mm` for DB16) anchorage hooks clamped strictly inside opposite concrete cover + stirrup + opposite bar, and staggered bottom UP-hooks inward by `maxBarD + 6 mm` (`~22 mm`) from top DOWN-hooks so opposing hooks pass cleanly side-by-side in parallel planes.
  - **Exact Green Column-Bar Inner-Face Clearance:** Added `getColClearInfo(ci, cj)` computing the actual inner face of the column corner vertical bars (`colHalf - 57 mm`) and clamped beam `halfCoreW` and terminating hook extensions strictly inside the green column bar cage (`minBeamToColMm = 28.3 mm`).
  - Kept orthogonal `beamY` (orange) and special/extra top bars (`ex`) cleanly separated in both elevation and longitudinal hook planes with zero red/orange/green overlap.
- **Verification:**
  - `node --check sw.js core/*.js render/*.js`, `cmp -s index.html RC_Plan_Pro_v11.05.html`, `sw.js` = `rc-plan-pro-v11.05` pass.
  - `runInternalSelfAudit()` = `4/4`, `calculateBOQ()` = `6,684.578 kg` / `65.499 m³` (`0.00` diff).
  - Programmatic 3D check confirmed `maxHookLenMm = 248 mm`, `minBeamToColMm = 28.3 mm`; visual close-ups (`v1105_joint_staggered_oblique.png`, `v1105_joint_staggered_side.png`) verified full staggered 12d hooks, zero mid-column gap, and zero red/orange/green collision; mobile `390×844` `0` overflow, `0` console/page errors.

## 2027-01-01 — Sprint 6 BIM Inspection Upgrades (`v11.06`, `schemaVersion: 198`)
- **Status:** Completed on `v11.06` (bumped forward from `v11.05` `395cfd3`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered:**
  1. **Model Sanity Strip (`#bim-sanity-strip` + `#bim-sanity-popover`):** Compact bar above the bottom CAD status bar summarizing per-level counts (`F0 / F1 / F2 / RF`) plus non-blocking `หลุดลอย / ซ้ำ / สั้น` warnings (`computeModelSanityReport`, `bimRefreshSanityStrip`, `bimToggleSanityDetails`) refreshed live inside `updateAll()`.
  2. **3D Analysis Layer Toggles (`D/C`, `M3`, `V2`, `Fy`):** Lightweight sprite-label toggles (`#bim-3d-ov-dc/m3/v2/fy`) inside `#r3d-layers` (`bimToggle3DLayer`, `bimRefresh3DAnalysisOverlay`), hooked into `_r3dRebuildMainModel()` in `render/rebar-3d.js`, preserving all 5 camera presets (`Iso / Top / Front / Side / Fit`) and disposing textures/materials cleanly when toggled OFF.
  3. **Synced Beam Inspector + Section Card (`#bim-beam-inspector`):** Triggered via `🔎 ตรวจคาน` (`#bim-btn-open-inspector`) or clicking a beam in Select (`V`) mode (`bimHandleCanvasBeamClick`). Displays 4 synced pure-SVG diagrams (`FBD`, `Shear V2`, `Moment M3`, `Deflection δ`) with an interactive x-axis probe slider/readout alongside a section/rebar summary card.
  4. **Release & Sync:** Classic `<script src="core/bim-inspector.js">` (no ES modules), bumped `v11.05` → `v11.06` (`schemaVersion: 197` → `198`), synced `index.html` ↔ `RC_Plan_Pro_v11.06.html` (`cmp -s`), removed `RC_Plan_Pro_v11.05.html`, updated `sw.js` (`rc-plan-pro-v11.06`, precached `./core/bim-inspector.js`), `manifest.json`, and `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + all inline `<script>` blocks (`24/24`, `0` ES modules, `657` unique DOM IDs) → passed.
  - `cmp -s index.html RC_Plan_Pro_v11.06.html` → passed.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors):
    - `runInternalSelfAudit()` → `4/4 passed`.
    - `calculateBOQ()` → `6,684.578 kg` / `65.499 m³` (`0.00` diff).
    - Model Sanity Strip: clean baseline `0/0/0`, synthetic floating column + duplicate beam + short beam detected `1/1/1` with details popover.
    - 3D Analysis Layers: `36` sprites rendered across beams, all 5 camera presets (`iso/top/front/side/fit`) passed, `cleanedUp: true` on toggle OFF.
    - Beam Inspector: `4` synced SVG charts + `1` section SVG, probe `0.25` (`x = 1.00 ม.`) vs `0.75` (`x = 3.00 ม.`) updated live readout cleanly.
    - Mobile `390×844`: `0` horizontal overflow (`390 === 390`) on main view and `#bim-beam-inspector`.

## 2027-01-01 — UX & Beam Inspector SVG Polish (`v11.07`, `schemaVersion: 199`)
- **Status:** Completed on `v11.07` (`calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (from `gemini-frontend-design` review of `v11.06`):**
  1. **Auto-Hide `#dc-3d-overlay` in 3D Rebar Studio:** `toggleMain3DRebarStudio(true)` in `render/rebar-3d.js` auto-collapses & hides `#dc-3d-overlay` (restoring it on exit in 3D view) and adds a compact `✕ ออก 3D` button (`#r3d-btn-exit`) inside `#r3d-layers` so `#r3d-layers` and `#r3d-cam-bar` (`Iso / Top / Front / Side / Fit`) never overlap on Desktop or Mobile.
  2. **Responsive `< 1024px` Drawer Sidebars:** `#left-sidebar` and `#right-sidebar` auto-collapse on `< 1024px` at initial load and open as floating overlay drawers with `#sb-mobile-backdrop` (`applySidebarState`, `closeMobileSidebars`), giving mobile `390×844` full canvas width immediately.
  3. **Pinned Sanity Strip Warnings (`shrink-0`):** Split `#bim-sanity-strip` into a scrollable left level-count strip (`F0 / F1 / F2 / RF`) and a pinned right warning group (`หลุดลอย / ซ้ำ / สั้น`, `shrink-0`) so warnings never clip on narrow desktop or mobile.
  4. **Synced Beam Inspector SVG Polish (`core/bim-inspector.js`):** Fixed probe slider sync (`probeFrac.toFixed(2)`), expanded left/right SVG margins (`padL=58, padR=24`) with explicit `0` ticks & sign conventions (`+ขึ้น / -ลง`, `-M บน / +M ล่าง`, `แอ่นลง (+)`), added edge-safe floating probe callouts (`text-anchor` auto-flip at `x=0` and `x=L`), added direct click-to-scrub (`bimScrubChart`), and tightened mobile modal header (`✕ ปิด` on row 1).
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline `<script>` (`24/24`, `0` ES modules, `660` unique DOM IDs), `cmp -s index.html RC_Plan_Pro_v11.07.html` → passed.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg` / `65.499 m³` (`0.00` diff), `dcHidden: true`, `lsHidden/rsHidden: true` + `mainW: 390` on mobile init, `warnVisible: true` on desktop & mobile, probe slider & anchor flip verified at `x = 0.00 / 2.00 / 4.00 ม.`.

## 2027-01-01 — Phase 1 Mobile Layout & Compact Header (`v11.08`, `schemaVersion: 200`)
- **Status:** Completed via `superagent-lite` (`calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered:**
  1. **Compact responsive header:** `#app-header` / `#hdr-brand-row` / `#hdr-toolbar` IDs + CSS media queries. `< 1024px` → 2 rows only (brand row with truncating `#stage-badge` and right-pinned `ขวา ◨`, plus one horizontally scrollable toolbar row with a thin scrollbar). `≥ 1024px` → toolbar flexes beside the brand (`flex: 1`, `justify-content: flex-end`), so 1280×800 packs into 2 rows instead of 3.
  2. **Mobile-safe dropdowns:** on `< 1024px` `.nav-dropdown` becomes `position: fixed`, anchored by `_positionNavMenuMobile()` (clamped to viewport, `max-height` to screen bottom), so the scrolling toolbar can't clip them. Menus close on toolbar scroll / width change.
  3. Sidebar drawers (`< 1024px`) from v11.07 re-verified (open 320px + backdrop, close hides).
- **Verified By:** `node --check` (sw.js, core/*.js, render/*.js, inline scripts), `0` ES modules, `663` unique IDs, `cmp -s index.html RC_Plan_Pro_v11.08.html`; Playwright 1280×800 + 390×844: header height `125 → 87 px` (desktop) and `237 → 84 px` (mobile), `0` right-edge clipping (was `stage-badge`, `btn-toggle-right-sb`), `scrollWidth == clientWidth`, export dropdown fully in viewport, `runInternalSelfAudit()` `4/4`, `0` console/page errors.

## 2027-01-01 — 3D Analysis Legend, Solid/Diagram Toggle & Pipeline Status Strip (`v11.09`, `schemaVersion: 201`)
- **Status:** Completed on `v11.09` (`calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered:**
  1. **3D Analysis Legend + Live Min/Max Badge (`#bim-3d-legend`):** Diverging blue–white–red scale for signed `M3` (`t-m`) / `V2` (`t`), pass/warn/fail ramp for `D/C` (`–`), and discrete steel-grade scale for `Fy` (`ksc`) displaying live `Min`/`Max` with governing element IDs read directly from `takedown.beamDCMap.get(b)` (fixed fallback bug). Auto-hides when all layers are off or when exiting 3D Rebar Studio. Full light-theme styling included.
  2. **Display Mode Toggle (`Solid` vs `Diagram`):** Added segmented toggle `#bim-3d-mode-solid` / `#bim-3d-mode-diagram` inside `#r3d-layers` switching `bim_analysis_overlay` between solid color-mapped member envelopes (`BoxGeometry` parsed from `b.size`) and vertex-colored translucent parabolic/linear diagram ribbons (`BufferGeometry` + crisp outline `THREE.Line`), disposed cleanly on toggle.
  3. **Compact Pipeline Status Strip (`#bim-pipeline-strip`):** Slim single-row `INPUT → ANALYSIS → DESIGN | Rev N` bar placed right below the 2-row mobile header (zero impact on header height). Automatically tracks geometry/material signature changes in `updateAll()` (`Rev` increments, flips `ANALYSIS` to `รอวิเคราะห์`), with clickable refresh (`bimRunPipelineRefresh()`).
  4. **Overlay Collision Fix:** Kept `#r3d-cam-bar` single-row on mobile and positioned `#bim-3d-legend` at `bottom-[58px] left-2.5` so it never collides with `#r3d-cam-bar` or `#r3d-layers` on either Desktop (`1280×800`) or Mobile (`390×844`).
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js` + inline scripts (`0` ES modules, `671` unique DOM IDs), `cmp -s index.html RC_Plan_Pro_v11.09.html` → passed.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors):
    - `runInternalSelfAudit()` → `4/4 passed`, `calculateBOQ()` → `6,684.578 kg` / `65.499 m³` (`0.00` diff).
    - Header preserved: Desktop `87 px`, Mobile `84 px`, `0` right-edge clipping, `scrollWidth == clientWidth`.
    - Live solver data: `M3` (`Min: -3.48 B7 | Max: +2.49 B7 t-m`), `D/C` (`Min: 0.11 B47 | Max: 0.48 B31 –`).
    - Mode toggle: `Solid` (`72 meshes, 0 lines, 36 sprites`) vs `Diagram` (`72 meshes, 72 lines, 36 sprites`).
    - Zero overlay collision (`overlapLegCam/LegLayers/CamLayers: false` on both viewports), all 5 camera presets passed, clean hide & disposal on toggle OFF.

## 2027-01-01 — 3D Hook/Bend rCL Geometry, Special Bar Clearance & rCL Inspection Toggle (`v11.10`, `schemaVersion: 202`)
- **Status:** Completed on `v11.10` (`calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered:**
  1. **135° Stirrup Hook Geometry (`_r3dBuildStirrupTubeGeo` in `render/rebar-3d.js`):** Computed explicit `rIn = 2.0 * dM` → `rCL = rIn + dM * 0.5`, straight tail extension `hookLen = Math.max(6 * dM, 0.075)` compensating for the 135° arc corner setback (`tail = Math.min(hookLen + rCL * 0.65, Math.min(hw, hh) * 0.92)`), and longitudinal Z-fighting offset `dz = Math.max(dM * 0.85, 0.006)`. Attached `{ rInM, rCL, hookLen, angleDeg: 135 }` on `geo.userData`.
  2. **3-Plane Hook Separation at Beam-Column Joints (`render/rebar-3d.js`):** Fixed `exStagger` on special extra top bars (`botStagger + Math.max(dTopM, dExM) + 0.004`) so Top Main, Bottom Main, and Special Extra Top hooks never share a plane and maintain `≥ 0.004 m` clearance inside the confined column core (clamped after cover + stirrup + opposing bar). Upgraded secondary beam (`secBeam`) hooks to explicit `rIn + d/2` (`rCL`) and `>= 12d` extension.
  3. **Non-Destructive `🔍 rCL` Inspection Toggle (`#r3d-btn-hook-inspect`):** Added `r3dToggleHookInspect()` and `hook_inspect_overlay` rendering cyan (`top`), rose (`special`), and amber (`bot`) `rCL` centerline curves alongside emerald confined column core wireframes (zero mutation to `calculateBOQ()`).
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js`, `0` ES modules, `672` unique DOM IDs, `cmp -s index.html RC_Plan_Pro_v11.10.html` → passed.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors):
    - `runInternalSelfAudit()` → `4/4 passed`, `calculateBOQ()` → `6,684.578 kg` / `65.499 m³` before & after `rCL` toggle (`0.00` diff).
    - `hook_inspect_overlay`: `128` hook centerlines (`48` top, `48` bot, `32` special) + `36` confined core boxes, cleanly disposed on toggle OFF.
    - Oblique close-up screenshots (`v1110_joint_oblique_closeup.png`, `v1110_joint_oblique_rcl.png`, `v1110_mobile_3d_rcl.png`) confirmed 3 distinct staggered hook planes, crisp 135° stirrup tails, and zero collision/overflow.

## 2027-01-01 — 3D Pile Dowels (12D), Lean/Sand Sub-Base, 5-Pile Layout & A-A Footing Spec Card (`v11.11`, `schemaVersion: 203`)
- **Status:** Completed on `v11.11` (bumped forward from `v11.10` `f72ba17`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered:**
  1. **Fixed `getPileOffsets(f)` Bug + 5-Pile Layout (`render/rebar-3d.js`, `index.html`):** Fixed 3D call site (`getPileOffsets(w, l, pCount, pDia)` → `getPileOffsets(f)`) so multi-pile footings render all piles in 3D, and added `n === 5` (4 corners + 1 center) to `getPileOffsets(f)`.
  2. **3D Sub-Base Layers & Per-Pile Dowel Bars (`render/rebar-3d.js`):** Added translucent `lean` concrete (`0.05 m`) and compacted `sand` bed (`0.10 m`) beneath every footing (`getConcMat` colors). Rendered per-pile dowel bars (`4-DB12`/pile for F1–F4, `4-DB16`/pile for F5+) emerging from each pile head with `12D` `rCL`-filleted bends clamped inside footing cover, offset clear of pedestal/column starter bars.
  3. **2D Plan `C/F` Callouts, Dashed Piles, Section `A-A` & Per-Footing Spec Card (`index.html`):** Added dashed pile projection outlines and `Column/Footing` (`C1/F1`) labels alongside `T/B` elevation tags; labeled `A-A` section arrows; added Section `A-A` elevation datums (`GL ±0.00`, `T`, `Cut`, `B`, `Sand`) and `4-DB12`/`4-DB16` 12D dowel hooks (fixed `pEmbedM` reference); added standalone `#fd-spec-card` inside `#footingdetail-control-bar` (size, pile count, safe load, dowel spec, concrete, formwork, lean 50mm, sand 100mm).
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js`, `0` ES modules, `673` unique DOM IDs, `cmp -s index.html RC_Plan_Pro_v11.11.html` → passed.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors):
    - `runInternalSelfAudit()` → `4/4 passed`, `calculateBOQ()` → `6,684.578 kg` / `65.499 m³` (`0.00` diff).
    - `getPileOffsets(5-pile)` → `5`, `collectModelRebarData3D({floorFilter:0})` → `footing: 16, lean: 16, sand: 16, pedestal: 16, bentBars: 64`.
    - `#fd-spec-card` visible & populated on both Desktop and Mobile (`1280/1280`, `390/390`).

## 2027-01-01 — Footing Rebar Geometry Upgrade: rCL-Filleted Mat, Outside Hoops, F3 Tri-Cap Clip & Visual-Only Dowels (`v11.12`, `schemaVersion: 204`)
- **Status:** Completed on `v11.12` (bumped forward from `v11.11` `7bb4496`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/rebar-3d.js`):**
  1. **Continuous `rCL`-Filleted Footing Mats (Both `F1_CAGE` & Spread/Multi-Pile):** Replaced sharp `pushSeg` corners with continuous `pushBentBar(..., rCL)` (`rIn = 3d/4d`, `rCL = rIn + d/2`). Strictly separated X vs Z bar layers by exact `dBarM` and clamped vertically inside `[yFootBot + covSide + dBarM/2, yFootTop - covSide - dBarM/2]`.
  2. **Outside-Hugging Perimeter Hoops:** Offset perimeter confining hoops cleanly outside the bent-up leg plane by `dBarM/2 + dHoopM/2 + 0.002 m` so hoops never intersect main mat bars.
  3. **Triangular `F3` 3-Pile Cap Clipping & Triangular Hoop:** Clipped X/Z mat bars to the chamfered triangle boundary (`triHalfXAtZ` / `triMinZAtX`) and rendered closed triangular confining hoops for 3-pile caps.
  4. **Visual-Only `pileDowel` Group:** Moved pile dowels out of `'footing'` into a dedicated sky-blue `'pileDowel'` visual overlay group (`#0284c7`, never counted in `calculateBOQ()`).
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js`, `0` ES modules, `673` unique DOM IDs, `cmp -s index.html RC_Plan_Pro_v11.12.html` → passed.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors):
    - `runInternalSelfAudit()` → `4/4 passed`, `calculateBOQ()` → `6,684.578 kg` / `65.499 m³` (`0.00` diff).
    - Spread footing (`272` continuous `footing` bent bars) + synthetic `F3` 3-pile cap (`3` piles, `21` clipped `footing` bent bars, `12` visual-only `pileDowel` markers).
    - Visual close-ups (`v1112_desktop_spread_footing_closeup.png`, `v1112_desktop_f3_tricaps_closeup.png`) confirmed crisp `rCL` bends, zero Z-fighting, proper hoop clearance, and clean `F3` triangular geometry.

## 2027-01-01 — Toggleable Visual-Only Pile Dowel Overlay (`v11.13`, `schemaVersion: 205`)
- **Status:** Completed on `v11.13` (bumped forward from `v11.12` `4752ab1`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered:**
  - Added `#r3d-chk-dowel` (`Dowel เข็ม`) checkbox inside `#r3d-layers` wired to `r3dState.showPileDowels` (`render/rebar-3d.js`, `index.html`) so the sky-blue visual-only `pileDowel` overlay can be toggled ON/OFF cleanly without affecting structural footing mats or `calculateBOQ()`.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js`, `cmp -s index.html RC_Plan_Pro_v11.13.html` → passed.
  - Playwright: `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), synthetic `F3` toggle ON→OFF→ON: `258 → 246 → 258` (`diff: 12`), `0` console/page errors.

## 2027-01-01 — F3 3-Tier Color-Coded Mat (a/b/c + d Hoop) & Per-Footing Isolation Table (`v11.14`, `schemaVersion: 206`)
- **Status:** Completed on `v11.14` (bumped forward from `v11.13` `9c307da`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/rebar-3d.js`, `index.html`):**
  1. **Color-Separated Footing Tiers (`R3D_COLORS`):** Added distinct high-contrast colors for `footMatA` (`#ea580c` orange, tier `a`), `footMatB` (`#2563eb` blue, tier `b`), `footMatC` (`#9333ea` purple, tier `c`), and `footHoop` (`#e11d48` rose, perimeter tie `d`) — clearly separated from `column` (green) and visual-only `pileDowel` (sky blue).
  2. **3-Tier `F3` Triangular Mat + Widened Apex Taper:** Added upper diagonal strut tier `c` (`footMatC`, purple) connecting all 3 pile heads on `F3` caps, widened apex taper from `0.28` → `0.38` so apex pile dowels sit inside the triangular hoop `d`, and kept all 90° `rCL` bends strictly clamped inside `h - 2*cover`.
  3. **Per-Footing Isolation Dropdown & Tier Tag Table:** Added `#r3d-foot-isolate` (`ทั้งอาคาร` / `เฉพาะ F1–F5`) + `#r3d-btn-foot-tags` (`🏷️ a/b/c/d`) inside `#r3d-layers` and `#r3d-foot-tag-table` at `bottom-[58px] right-2.5` (with light-theme support), hiding beams/columns/slabs/roof when isolating a single footing.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js`, `0` ES modules, `677` unique DOM IDs, `cmp -s index.html RC_Plan_Pro_v11.14.html` → passed.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors):
    - `runInternalSelfAudit()` → `4/4 passed`, `calculateBOQ()` → `6,684.578 kg` / `65.499 m³` (`0.00` diff).
    - Isolated `F3` (`1.60×1.50×0.80 ม.`): `footMatA: 10`, `footMatB: 9`, `footMatC: 10`, `footHoop: 2`, `pileDowel: 12`, `column: 4`, `roofVisible: false`, `#r3d-foot-tag-table` visible with exact swatches/specs.
    - Overflow: `1280/1280` & `390/390`; screenshots `v1114_desktop_f3_isolated_tiers.png`, `v1114_mobile_f3_isolated_tiers.png`, `v1114_desktop_full_color_tiers.png` visually confirmed.

## 2027-01-02 — Lock 1-Pile Footing F1 to Type (ค) Full Enclosing Basket & B.E. 2566 Embedment (`v11.15`, `schemaVersion: 207`)
- **Status:** Completed on `v11.15` (bumped forward from `v11.14` `d9ba014`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/rebar-3d.js`):**
  1. **Enforced `pileEmbedM >= 0.15 m`** on 1-pile footings (`pCount === 1`) to comply with Ministerial Regulation B.E. 2566 (`กฎกระทรวง พ.ศ. 2566`) while retaining the Type (ค) full enclosing basket (`F1a` orange X U-bars, `F1b` blue Z U-bars, `F1d` rose 5-DB12 confining hoops, green column starter bars, sky-blue visual-only `pileDowel`).
  2. **Compliance Badge in `#r3d-foot-tag-table`:** Displays `✅ แบบ (ค) ตะกร้อเต็มลูก • ฝังหัวเข็ม XX ซม. (กฎกระทรวง 2566 ≥ 15 ซม.)` when inspecting 1-pile footings.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js`, `cmp -s index.html RC_Plan_Pro_v11.15.html` → passed, `0` ES modules.
  - Playwright (`1280×800`, `0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), isolated `F1` (`footMatA: 11`, `footMatB: 11`, `footHoop: 5`, `pileDowel: 4`, `column: 4`, `pileEmbedM: 0.25`), screenshot `v1115_desktop_f1_type_c.png` visually confirmed.

## 2027-01-02 — Fix F1 Option (ค) Full Cage Count, Color Palette & Pile Head Visibility (`v11.16`, `schemaVersion: 208`)
- **Status:** Completed on `v11.16` (bumped forward from `v11.15` `b25fde5`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/rebar-3d.js`):**
  1. **Realistic `6+6-DB12` Full Cage (No Overcrowding):** Replaced overcrowded `11-DB12` alternating U-bars on `0.80×0.80×0.60 m` `F1` with a clean closed full cage (`nVisX/nVisZ = 4..6` bars/dir ~13 cm spacing): bottom mat + vertical legs + 90° inward top hooks, X vs Z separated by `dBarM`.
  2. **Option (ค) Color Palette & Synced Legend (`#r3d-foot-tag-table`):** Unified full cage (`footCage`) `#1D4ED8` blue, outside horizontal perimeter ties (`footTieF1` / `F1d`, 5 closed rings) `#EA580C` orange, column starter bars (`column`) `#16A34A` green, visual-only dowel bars (`pileDowel`) `#9333EA` purple.
  3. **Distinct Pile Head Embedment (`≥ 15 cm`):** Boosted `pile` concrete contrast (`opacity: 0.48`, slate `0x475569` light / `0x94a3b8` dark) so the embedded pile head (`25 cm` on `F1`) is unmistakably legible.
- **Verified By:**
  - `node --check sw.js core/*.js render/*.js`, `cmp -s index.html RC_Plan_Pro_v11.16.html` → passed, `0` ES modules.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), isolated `F1` (`footCage: 12`, `pileDowel: 4`, `column: 4`, `piles: 1`, `pileEmbedM: 0.25`), overflow `1280/1280` & `390/390`.
  - Close-up screenshots `v1116_desktop_f1_option_c.png` & `v1116_mobile_f1_option_c.png` visually confirmed.

## 2027-01-02 — Isolated F1 2D Section A-A Callout Panel (`v11.17`, `schemaVersion: 209`)
- **Status:** Completed on `v11.17` (bumped forward from `v11.16` `06fb19d`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/rebar-3d.js`, `index.html`, `RC_Plan_Pro_v11.17.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  1. **Paired 2D Section A-A SVG Panel (`#r3d-foot-section-panel`):** Auto-opens on desktop (`>= 768px`) when isolating 1-pile footing `F1`, collapsed by default on mobile with `📐 A-A` toggle button (`#r3d-btn-foot-sec`) inside `#r3d-foot-tag-table`.
  2. **Crisp Dimensions & Sub-base Layers:** Pure inline SVG (`viewBox="0 0 326 232"`, no invalid `height="auto"` attr) showing footing width (`W` + `W/2`/`W/2`), depth (`d`), `T`/`B` levels, pile embedment (`≥ 15 cm`, B.E. 2566), lean concrete (`0.05 m`), compacted sand bed (`0.10 m`), and pile size/embedment label.
  3. **Option (ค) Color-Coded Leader Callouts:** Blue `#1D4ED8` full cage (`footCage`), orange `#EA580C` outside perimeter ties (`F1d`), green `#16A34A` column starters, and purple `#9333EA` visual-only dowels (`12D`) cleanly separated above the sub-base notes with zero text overlap.
  4. **Mobile Non-Overlap Guard:** Opening `#r3d-foot-section-panel` on viewports `< 768px` temporarily hides `#r3d-foot-tag-table` so neither panel overlaps the other or `#r3d-cam-bar`.
- **Verified By:**
  - `node --check render/rebar-3d.js`, `cmp -s index.html RC_Plan_Pro_v11.17.html` → passed, `0` ES modules.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), overflow `1280/1280` & `390/390`, `overlapSecTbl/overlapSecCam/overlapTblCam` all `false`.
  - Screenshots `v1117_desktop_f1_section_aa.png` & `v1117_mobile_f1_section_aa.png` visually confirmed.

## 2027-01-02 — Fix F1 Section A-A SVG Clarity, Pile-Head Clearance & Mobile Collapsible Layout (`v11.18`, `schemaVersion: 210`)
- **Status:** Completed on `v11.18` (bumped forward from `v11.17` `ed0cb3d`; `schemaVersion` bumped monotonically `209 → 210`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/rebar-3d.js`, `index.html`, `RC_Plan_Pro_v11.18.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  1. **Separated Left Dimension Lines:** Outer line (`x=30`: `T`, `0.60`, `B`, `0.05`, `0.10`) and inner green embedment line (`x=70`: `≥25cm` spanning Cut-off to `B`) eliminate label overlap completely.
  2. **Structurally Accurate Option (ค) + B.E. 2566 2D Section:** Blue full cage bottom mat (`#1D4ED8`) seats cleanly **above** the 25 cm embedded pile cut-off, side legs wrap outside the pile width with bottom hooks terminating outside the pile faces, orange `F1d` confining ties (`#EA580C`) wrap outside the pile hatch, green column starters (`#16A34A`) terminate above the blue mat, and purple visual-only `12D` dowels (`#9333EA`) emerge cleanly from the pile core.
  3. **Clean Right-Side Leaders:** Reordered and spaced all 4 rebar callouts + 2 sub-base notes (`viewBox="0 0 346 214"`) so zero leaders or labels cross the pile head or cage.
  4. **Mobile `390×844` Collapsible 3D Menu & Compact Dock:** Added `#r3d-btn-layers-fold` (`▾ ย่อ` / `▸ เมนู`, `r3dToggleLayersPanel()`) that auto-folds `#r3d-layers-body` when `Section A-A` opens on `< 768px`, expanding clear unobstructed 3D height from `130px` to `300px` with zero overlaps.
- **Verified By:**
  - `node --check sw.js render/rebar-3d.js render/svg-sheet.js`, `cmp -s index.html RC_Plan_Pro_v11.18.html` → passed, `0` ES modules.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), overflow `1280/1280` & `390/390`, `clearGapY: 300px` on mobile, all overlap checks `false`.
  - Screenshots `v1118_desktop_f1_section_aa.png` & `v1118_mobile_f1_section_aa.png` visually confirmed.

## 2027-01-02 — Align 3D F1 1-Pile Footing Geometry with Approved Section A-A (`v11.19`, `schemaVersion: 211`)
- **Status:** Completed on `v11.19` (bumped forward from `v11.18` `33b2087`; `schemaVersion` bumped monotonically `210 → 211`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/rebar-3d.js`, `index.html`, `RC_Plan_Pro_v11.19.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  1. **Raised 3D Blue Full Cage (`footCage`, `#1D4ED8`):** Elevated bottom mat cleanly above the 25 cm embedded pile head (`yBotClamp = yFootBot + pileEmbedM + 0.015 + dBarM/2` → `-1.529 m` vs `pileTopY = -1.550 m`), eliminating all bars passing through the solid pile head while keeping top inward 90° hooks inside cover (`maxY = -1.281 m`).
  2. **5 Compact Orange Perimeter Ties (`footTieF1`, `#EA580C`):** Distributed 5 closed rectangular ties evenly strictly along the raised cage height (`yBotZ + 0.012` to `yTopZ - 0.012`) wrapping outside the blue cage.
  3. **Clear Green Column Starters (`#16A34A`) & Purple Dowels (`#9333EA`):** Seated green starter bars cleanly above the raised blue Z-mat (`minY = -1.495 m`) with outward 90° hooks inside the cage, and positioned purple visual-only `12D` pile dowels tightly inside the pile core (`dowelOff = 0.042 m`) rising to upper-mid cage (`maxY = -1.362 m`, cleanly separated from starters and top mat, zero BOQ impact).
- **Verified By:**
  - `node --check sw.js render/rebar-3d.js render/svg-sheet.js`, `cmp -s index.html RC_Plan_Pro_v11.19.html` → passed, `0` ES modules.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), overflow `1280/1280` & `390/390`, 3D Y-elevation check confirmed (`footCage -1.529..-1.281`, `column -1.495..0.640`, `pileDowel -1.850..-1.362`).
  - Side-by-side 3D + Section A-A close-up screenshots `v1119_desktop_f1_3d_match.png` & `v1119_mobile_f1_3d_match.png` visually confirmed.

## 2027-01-02 — Tighten F1 3D Orange Ties (Zero Corner Flare) & Radial Starters/Dowels for Iso/Front/Side (`v11.20`, `schemaVersion: 212`)
- **Status:** Completed on `v11.20` (bumped forward from `v11.19` `228bac4`; `schemaVersion` bumped monotonically `211 → 212`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/rebar-3d.js`, `index.html`, `RC_Plan_Pro_v11.20.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  1. **Snug 5 Orange `F1d` Ties with Zero Corner Flare:** Tightened `hoopGap` (`dBarM/2 + dRingM/2 + 0.001`), reduced `rCLBar` bend radius to `2.5d + d/2`, and inset all 5 `footTieF1` rings strictly onto the straight vertical legs (`yTieMin = yBotZ + yTieInset` → `-1.496 m` to `-1.314 m`) so every tie hugs the blue cage flush with zero flared corners.
  2. **Clear `Iso` / `Front` / `Side` Separation of Green Starters & Purple `12D` Dowels:** Bent 1-pile `F1` green column starter hooks radially outward at 45° above the raised blue mat (`minY = -1.495 m`) and tightened purple visual-only `12D` dowels inside the pile core (`dowelOff = 0.165*pDia`, `maxY = -1.367 m`) so both sets and the 25 cm pile head embedment read cleanly from `Iso`, `Front`, and `Side` views.
- **Verified By:**
  - `node --check sw.js render/rebar-3d.js render/svg-sheet.js`, `cmp -s index.html RC_Plan_Pro_v11.20.html` → passed, `0` ES modules.
  - Playwright Desktop `1280×800` (`Iso`, `Front`, `Side`) + Mobile `390×844` (`Iso`) (`0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), overflow `1280/1280` & `390/390`.
  - Screenshots `v1120_desktop_f1_iso.png`, `v1120_desktop_f1_front.png`, `v1120_desktop_f1_side.png`, and `v1120_mobile_f1_iso.png` visually confirmed.

## 2027-01-02 — Replace F1 Footing Hoops with Clean 2D X/Z Bottom+Top Mesh & Column-Only Ties (`v11.21`, `schemaVersion: 213`)
- **Status:** Completed on `v11.21` (bumped forward from `v11.20` `a8579ec`; `schemaVersion` bumped monotonically `212 → 213`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/rebar-3d.js`, `index.html`, `RC_Plan_Pro_v11.21.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  1. **Removed ALL Footing-Sized Rectangular Hoops on `F1` (`pCount <= 1`):** Eliminated `pushClosedRectH` wrapping the footing body (`footHoops: 0`).
  2. **2D Straight X/Z Bottom & Top Grid Meshes:** Built straight `pushSeg` bars in X & Z directions using `Math.ceil(span / spacing) + 1` inside cover: Bottom Mesh (`#1D4ED8` blue, `y = -1.519 / -1.507 m`) and Top Mesh (`#EA580C` orange, `y = -1.293 / -1.281 m`).
  3. **Column Starters (`#16A34A`) Down to Bottom Mesh & Column-Only Ties:** Extended green column starters down to rest cleanly on top of the Bottom Mesh (`minY = -1.491 m`, `y ≈ cover`) with `≥ 15 cm` 90° L-hooks, and restricted column ties (`stirrup`) strictly to the column shaft above the footing (`colTiesMinY = -1.140 > yFootTop = -1.200`, `allColTiesAboveFooting: true`).
  4. **Synced Paired 2D Section A-A (`F1`) SVG:** Updated `_r3dBuildF1SectionSvg` and `#r3d-foot-tag-table` to match the 2D X/Z Bottom+Top Mesh and column-only ties 1:1.
- **Verified By:**
  - `node --check sw.js render/rebar-3d.js render/svg-sheet.js`, `cmp -s index.html RC_Plan_Pro_v11.21.html` → passed, `0` ES modules.
  - Playwright Desktop `1280×800` (`Iso`, `Front`) + Mobile `390×844` (`Iso`) (`0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), overflow `1280/1280` & `390/390`, `footHoops: 0`, `allColTiesAboveFooting: true`.
  - Screenshots `v1121_desktop_f1_iso.png`, `v1121_desktop_f1_front.png`, and `v1121_mobile_f1_iso.png` visually confirmed.

## 2027-01-02 — Dual F1 3D & Section A-A Modes by Pile Count: Spread 2D Mesh (`pCount=0`) vs 1-Pile Option ค (`pCount=1`) (`v11.22`, `schemaVersion: 214`)
- **Status:** Completed on `v11.22` (bumped forward from `v11.21` `b3567b7`; `schemaVersion` bumped monotonically `213 → 214`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/rebar-3d.js`, `index.html`, `RC_Plan_Pro_v11.22.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  1. **1-Pile Footing (`pCount === 1`, Option ค):** Raised Blue Full Cage (`6+6-DB12`) cleanly above 25 cm embedded pile head (`cageMinY = -1.529 m`), 5 snug Orange `F1d` perimeter ties along straight vertical cage legs with zero corner flare, radial green column starters, purple visual-only `12D` pile dowels, and synced Option (ค) `Section A-A` SVG (also aligned 2D blue cage + 5 orange ties strictly above pile cut-off).
  2. **Spread Footing (`pCount === 0`, 2D Flat X/Z Mesh):** Straight `pushSeg` 2D X/Z Bottom Mesh (`12` blue bars) + Top Mesh (`12` orange bars), `0` footing-sized hoops, green column starters down to Bottom Mesh with `≥ 15 cm` 90° L-hooks, column-only ties strictly above footing (`allColTiesAboveFooting: true`), and synced Spread `Section A-A` SVG.
- **Verified By:**
  - `node --check sw.js render/rebar-3d.js render/svg-sheet.js`, `cmp -s index.html RC_Plan_Pro_v11.22.html` → passed, `0` ES modules.
  - Playwright Desktop `1280×800` (`0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), both `onePile` (`cageCnt: 12`, `f1dTiesCnt: 5`, `allColTiesAboveFooting: true`) and `spread` (`footHoops: 0`, `botMeshCnt: 12`, `topMeshCnt: 12`, `allColTiesAboveFooting: true`) verified.
  - Screenshots `v1122_f1_1pile_option_c.png` & `v1122_f1_spread_2dmesh.png` visually confirmed.

## 2027-01-02 — Wire `window.RCPlanFootingRebar` Engine into 3D & F1 Section A-A (`v11.23`, `schemaVersion: 215`)
- **Status:** Completed on `v11.23` (bumped forward from `v11.22` `4d68c6d`; `schemaVersion: 215`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/footing-rebar.js`, `render/rebar-3d.js`, `index.html`, `RC_Plan_Pro_v11.23.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  1. **Shared `CylinderGeometry` Cache & `createBarSegment` (`render/footing-rebar.js`):** Replaced `CatmullRomCurve3` + `TubeGeometry` on isolated F1 rebar with `createBarSegment` + `createBentSegments` backed by a shared `CylinderGeometry` / `SphereGeometry` cache (`tubeCount: 0`, `cylGeos: 1` for 72 segments), cleanly disposed via `RCPlanFootingRebar.dispose()` on 3D exit (`cacheAfterExit: { cylGeos: 0, elbowGeos: 0, mats: 0 }`).
  2. **Single-Source `resolveF1RebarSpec(calc)`:** Fed both 3D F1 rebar and 2D `Section A-A` SVG (dots + labels) + Legend from `resolveF1RebarSpec(calc)` so e.g. `16-DB16` dynamically renders `8+8-DB16` (`8` dots) instead of hardcoded `6+6-DB12`.
  3. **Clean Concrete & Auto-Framing:** Added `buildFootingConcrete` (translucent concrete + crisp subtle `EdgesGeometry` replacing heavy wireframes) and invoked `fitCameraToFooting()` automatically on 3D open, footing selection change, and camera presets.
  4. **Classic Script & PWA Sync:** Loaded `render/footing-rebar.js` via classic `<script>` tag (`0` ES modules), added `'./render/footing-rebar.js'` to `sw.js` `PRECACHE_ASSETS`, and bumped `CACHE_NAME` to `rc-plan-pro-v11.23`.
- **Verified By:**
  - `node --check sw.js render/footing-rebar.js render/rebar-3d.js render/svg-sheet.js`, `cmp -s index.html RC_Plan_Pro_v11.23.html` → passed, `0` ES modules.
  - Playwright Desktop `1280×800` + Mobile `390×844` (`0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), overflow `1280/1280` & `390/390`, `usedEngine: true`, `tubeCount: 0`, `resolvedBot: 8+8-DB16`, `svgHas8plus8: true`, `cacheAfterExit: 0`.
  - Screenshots `v1123_desktop_f1_16db16.png` & `v1123_mobile_f1_16db16.png` visually confirmed.

## 2027-01-02 — Exact 1:1 3D Extrusion of Reference `Section A-A (F1)` Photo (`v11.24`, `schemaVersion: 216`)
- **Status:** Completed on `v11.24` (bumped forward from `v11.23` `c2c170f`; `schemaVersion: 216`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/footing-rebar.js`, `render/rebar-3d.js`, `index.html`, `RC_Plan_Pro_v11.24.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  1. **1:1 3D Match to Reference `Section A-A (F1)` (`render/footing-rebar.js`):** Full-height blue outer vertical legs from `T - cover` down to `B + cover` with 90° inward top hooks and 90° inward bottom hooks stopping cleanly outside the 25 cm embedded pile faces + raised blue horizontal X/Z bottom mat strictly above the pile cut-off + 5 snug orange `F1d` perimeter rings distributed evenly from `B + cover` to `T - cover` (3 above pile, 2 confining pile zone) + green column starters resting cleanly above the raised blue mat with 90° outward L-hooks + purple visual-only `12D` pile dowels emerging from inside the pile core + compact proportional pedestal stub with column-only ties.
  2. **Zero `TubeGeometry` / `CatmullRomCurve3` & Clean Cache Disposal:** 100% built via `createBarSegment` + shared `CylinderGeometry` cache (`tubeCount: 0`, `cylCount: 132`, `cacheAfterExit: { cylGeos: 0, elbowGeos: 0, mats: 0 }`).
  3. **Respect `topBar: 'none'` in `resolveF1RebarSpec`** so spread footings without top steel do not render an extra top mesh.
- **Verified By:**
  - `node --check sw.js render/footing-rebar.js render/rebar-3d.js render/svg-sheet.js`, `cmp -s index.html RC_Plan_Pro_v11.24.html` → passed, `0` ES modules.
  - Playwright Desktop `1280×800` (`Iso`, `Front`) + Mobile `390×844` (`Iso`) (`0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), overflow `1280/1280` & `390/390`.
  - Screenshots `v1124_desktop_f1_iso.png`, `v1124_desktop_f1_front.png`, and `v1124_mobile_f1_iso.png` visually confirmed 1:1 against the reference Section A-A photo.

## 2027-01-02 — Standard `rCL` + `>= 12d` Bend/Hook Proportions on Blue F1a+b Cage Only (`v11.25`, `schemaVersion: 217`)
- **Status:** Completed on `v11.25` (bumped forward from `v11.24` `2a99ebb`; `schemaVersion: 217`; `calculateBOQ()` untouched, `0.00` diff: `6,684.578 kg` / `65.499 m³`).
- **Delivered (`render/footing-rebar.js`, `index.html`, `RC_Plan_Pro_v11.25.html`, `sw.js`, `manifest.json`, `render/svg-sheet.js`):**
  1. **Blue `F1a+b` Cage Bend/Hook Geometry ONLY (`render/footing-rebar.js`):** Added pure straight-chord 90° arc fillet (`rCL = rIn + d/2`, where `rIn = 3d` for `<= DB16` / `4d` for `>= DB20`) and `>= 12d` straight extension after the bend tangent (`hookReach12d = rCL + 12d`), clamped strictly inside concrete cover and stopping cleanly clear of the `>= 15 cm` embedded pile head, using `createBarSegment` + shared `CylinderGeometry` cache (`tubeCount: 0`, `cacheAfterExit: 0`).
  2. **Zero Unrequested Changes:** Orange `F1d` 5-layer perimeter ties, green column starters, purple visual-only dowels, concrete box, pile, `Section A-A` layout, and `calculateBOQ()` remain untouched.
- **Verified By:**
  - `node --check sw.js render/footing-rebar.js render/rebar-3d.js render/svg-sheet.js`, `cmp -s index.html RC_Plan_Pro_v11.25.html` → passed, `0` ES modules.
  - Playwright Desktop `1280×800` (`Iso`, `Front`) + Mobile `390×844` (`Iso`, `Front`) (`0` console/page errors): `runInternalSelfAudit()` `4/4`, `calculateBOQ()` `6,684.578 kg / 65.499 m³` (`0.00` diff), overflow `1280/1280` & `390/390`, `tubeCount: 0`, `cacheAfterExit: 0`.
  - Screenshots `v1125_desktop_f1_iso.png`, `v1125_desktop_f1_front.png`, `v1125_mobile_f1_iso.png`, and `v1125_mobile_f1_front.png` visually confirmed.

## 2027-01-02 — v11.26 (`schemaVersion: 218`): 3D Rebar-Layer Selector + Standalone F3 (3-Pile Chamfered-Hex 3-Way Fan) Preset
- **Status:** Completed on `v11.26` (`calculateBOQ()` untouched at `6,684.578 kg / 65.499 m³`, `0.00` diff; F1 `v11.25` geometry & `rCL + >=12d` bends untouched; zero ES modules).
- **Changes:**
  - `render/footing-rebar.js`:
    - Tagged F1 concrete/pile group (`userData.f1Role = 'concrete'`) and F1 rebar segments (`'cage' | 'ties' | 'starter' | 'dowel'`) without altering any `v11.25` coordinates or bend radii.
    - Added standalone `buildF3Footing3D(opts)` preset matching E.K. DESIGN **F3** (chamfered-equilateral-triangle hex `2.586 × 2.239 × 0.90 m`, lean concrete `0.05 m`, compacted sand `0.10 m`, 3 I-piles `0.40 × 0.40 m` at `1.20 m` spacing, 3-way fan `6-DB25` across Layer 1 Red `0°` / Layer 2 Green `+120°` / Layer 3 Blue `-120°`, `1-DB16` orange perimeter tie, and `4-DB16`/pile purple visual-only dowels) built exclusively with `createBarSegment` + shared `CylinderGeometry`/`SphereGeometry`/`MeshStandardMaterial` cache (`dispose()` clears all).
  - `render/rebar-3d.js` & `index.html`:
    - Added collapsible `#r3d-f1-filter-bar` inside `#r3d-layers-body` (auto-folds on mobile `390×844`) supporting both F1 (`ทั้งหมด`, `F1a+b`, `F1d`, `ตอม่อ`, `Dowel`, `คอนกรีต/เข็ม`) and F3 (`ทั้งหมด`, `ชั้น 1`, `ชั้น 2`, `ชั้น 3`, `รัดรอบ`, `Dowel`, `คอนกรีต/เข็ม`) via direct `.visible` toggling, synced with `#r3d-foot-tag-table` Legend rows and `Section A-A` SVG groups.
    - Exposed `เฉพาะ F3 (3 เข็ม)` in `#r3d-foot-isolate` dropdown and exported `window.r3dToggleF1RebarFilter`.
  - Release sync: `index.html` ↔ `RC_Plan_Pro_v11.26.html` (`cmp -s`), removed `RC_Plan_Pro_v11.25.html`, bumped `sw.js` (`rc-plan-pro-v11.26`), `manifest.json` (fixed valid JSON), and `render/svg-sheet.js`.
- **Verified By:**
  - `node --check sw.js render/footing-rebar.js render/rebar-3d.js render/svg-sheet.js` → passed
  - `cmp -s index.html RC_Plan_Pro_v11.26.html` → identical; zero `type="module"`
  - `runInternalSelfAudit()` → `4/4 passed`; `calculateBOQ()` → `6,684.578 kg / 65.499 m³` (`0.00` diff)
  - Playwright (`1280×800` + `390×844`) → `0` console/page errors, `0` horizontal overflow, `tubeCount: 0`, F3 `layer1/layer2/layer3/ties/dowel/concrete` toggle & Legend sync verified, F1 chips & geometry preserved, `cacheAfterExit: { cylGeos: 0, elbowGeos: 0, mats: 0 }`.

## 2027-01-02 — v11.27 (`schemaVersion: 219`): Live Cache-Busting + Whole-Building F3 Fan Rendering & One-Click F3 Filter Visibility
- **Status:** Completed on `v11.27` (`calculateBOQ()` unchanged at `6,684.578 kg / 65.499 m³`, `0.00` diff; F1 `v11.25` geometry untouched; zero ES modules).
- **Root Causes Fixed:**
  1. **Stale HTTP/SW Cache on Live Build:** Bumped `sw.js` `CACHE_NAME` to `rc-plan-pro-v11.27`, switched same-origin fetch to `fetch(req, { cache: 'no-cache' })` so online sessions always revalidate fresh assets, and added `?v=11.27` query strings to `render/footing-rebar.js?v=11.27` and `render/rebar-3d.js?v=11.27` in `index.html` & `sw.js`.
  2. **F3 Fallback to Old 1.40×1.30 Box in Whole-Building Mode:** Added `skipF3Footings` in `collectModelRebarData3D` and rendered every `F3` / `pileCount === 3` footing directly with `window.RCPlanFootingRebar.buildF3Footing3D` (3-way fan Layer 1 Red / Layer 2 Green / Layer 3 Blue, 1-DB16 Orange tie, 4-DB16/pile Purple dowels) even in `ทั้งอาคาร` mode.
  3. **Rebar-Layer Selector Visibility:** Added one-click `🔺 F3 (3 เข็ม)` button (`#r3d-btn-f3-preset`), auto-expanded `#r3d-layers-body` when isolating `F3`/`F1`, and auto-showed `#r3d-f1-filter-bar` whenever `F3` is active in the scene (`hasF3InScene` or isolated).
- **Verified By:**
  - `cmp -s index.html RC_Plan_Pro_v11.27.html` → identical; `node --check` passed; `0` ES modules.
  - `runInternalSelfAudit()` → `4/4`; `calculateBOQ()` → `6,684.578 kg / 65.499 m³` (`0.00` diff).
  - Playwright (`1280×800`) → `click_f3_btn` (`bodyOpen: true, barVisible: true, isF3: true, dowelHasDB16: true`), `whole_bldg_with_f3` (`barVisible: true, hasF3: true, l1: 6, l2: 6, l3: 6`), `cacheAfterExit: { cylGeos: 0, elbowGeos: 0, mats: 0 }`, `0` errors.

## 2027-01-02 — v11.27.1 (`sw.js: rc-plan-pro-v11.27.1`): 2D CAD Plan F3 Chamfered-Hex & Label Sync
- **Status:** Completed on `v11.27` (`calculateBOQ()` unchanged at `6,684.578 kg / 65.499 m³`, `0.00` diff; F1 `v11.25` geometry untouched; zero ES modules).
- **Changes:**
  - `index.html` ↔ `RC_Plan_Pro_v11.27.html`: synced 2D CAD Plan outline for `F3` / 3-pile footings to draw the exact E.K. DESIGN chamfered-equilateral-triangle hex (`2.59 × 2.24 × 0.90 m`), 3 equilateral I-pile markers (`I-0.40`, `S = 1.20 m`), and updated 2D spec label (`แผ่พัด 3 ทาง 3×(6-DB25) | รัดรอบ 1-DB16 | Dowel 4-DB16`) instead of the stale `1.40×1.30` box/label (strictly visual-only on 2D canvas, zero BOQ impact).
  - Bumped `sw.js` `CACHE_NAME` to `rc-plan-pro-v11.27.1` and 3D script query strings to `?v=11.27.1`, updated `manifest.json`.
- **Verified By:**
  - `cmp -s index.html RC_Plan_Pro_v11.27.html` → identical; `node --check` passed; `0` ES modules; `runInternalSelfAudit()` → `4/4`; `calculateBOQ()` → `6,684.578 kg / 65.499 m³` (`0.00` diff).
  - Playwright (`1280×800`): 2D CAD Plan F3 chamfered-hex + 3 piles + E.K. DESIGN label captured (`v1127_2d_plan_f3.png`); 3D whole-building (`hasF3: true, barVisible: true`) & isolated F3 (`isoOk: true, barStillVisible: true`), `cacheAfterExit: { cylGeos: 0, elbowGeos: 0, mats: 0 }`, `0` errors.
