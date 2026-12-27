# RC Plan Pro — Engineering & Repository Guardrails

These rules apply to all changes in `rc-plan-pro`, including upcoming Phase 3A work and beyond.

## 1. Script & Module Architecture
- **No ES modules.** Do not use `import`, `export`, or `<script type="module">`.
- All scripts in `core/`, `render/`, and `index.html` must remain classic global scripts compatible with offline/file-level execution and the existing service worker precache model.

## 2. Calculation Integrity
- **No `calculateBOQ()` mutation.** Do not modify or mutate `calculateBOQ()` (defined in [core/rc-design.js](file:///home/antigravity/PLAMplam/rc-plan-pro/core/rc-design.js)) when adding new shop-drawing, rendering, or Phase 3A features. Treat existing BOQ output as the protected baseline unless a task explicitly authorizes a BOQ change.
- **135° default stirrups.** Stirrup and tie hooks must default to `135°`.
- **Bar/stirrup count formula.** Use `Math.ceil(span / spacing) + 1` (i.e., `ceil(span/spacing)+1`) for spacing-based bar and stirrup counts.

## 3. Verification Before Commit
- **JavaScript syntax check.** Run `node --check` on every modified `.js` file (e.g., `core/*.js`, `render/*.js`, `sw.js`).
- **HTML entry sync.** Keep `index.html` and the active versioned HTML file (`RC_Plan_Pro_v10.77.html` currently) byte-for-byte identical, verified with:
  ```bash
  cmp -s index.html RC_Plan_Pro_v10.77.html
  ```
- **Service worker bump.** Bump `CACHE_NAME` in [sw.js](file:///home/antigravity/PLAMplam/rc-plan-pro/sw.js) (and update `PRECACHE_ASSETS` if files are added/renamed) whenever release assets change or a new version is shipped.

## 4. Workflow Notes
- Record significant milestones, rule updates, and verification results in [log.md](file:///home/antigravity/PLAMplam/rc-plan-pro/log.md).
- Keep changes minimal and scoped to the requested phase.
