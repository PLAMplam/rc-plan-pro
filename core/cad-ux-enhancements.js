// =============================================================================
// core/cad-ux-enhancements.js — v10.85 CAD UX Upgrades (4 Features)
//   1) No mid-typing numeric clamping (validate/clamp on blur / change / Enter)
//   2) Single-click Column Size Editor Bar with 5 scopes & live count
//   3) Multi-Select (Ctrl+Click & Mobile Toggle) for Column/Beam/Slab/Footing
//   4) Auto-update Slab DL from thickness (24 * thickCm) without mutating saved loads
// Classic global script (NO ES modules, file:// & GitHub Pages compatible)
// ZERO mutation to calculateBOQ() / ปร.4 / ปร.5 formulas.
// =============================================================================
(function (global) {
  'use strict';

  const uxState = {
    selectedColIdx: -1,
    multiMode: false,
    multiKind: null,       // 'column' | 'beam' | 'slab' | 'footing' | null
    multiIndices: new Set()
  };

  function _uxToast(msg, tone) {
    const el = document.getElementById('cp-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'fixed bottom-4 left-1/2 -translate-x-1/2 z-[10060] px-3.5 py-2 rounded-xl shadow-2xl border text-xs font-bold pointer-events-none max-w-[92vw] text-center ' +
      (tone === 'warn'
        ? 'bg-amber-900/95 text-amber-100 border-amber-500'
        : 'bg-slate-900/95 text-emerald-200 border-emerald-500');
    clearTimeout(el._uxTimer);
    el._uxTimer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  // ===========================================================================
  // UX 1: Safe Numeric Inputs — NEVER clamp/rewrite while user is typing
  // Commit cleanly on Enter / blur / change only.
  // ===========================================================================
  function uxSanitizeNumberOnCommit(el) {
    if (!el || el.tagName !== 'INPUT' || el.type !== 'number') return;
    const raw = String(el.value || '').trim();
    if (raw === '' || raw === '-' || raw === '.') return;
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    const hasMin = el.min !== '' && Number.isFinite(Number(el.min));
    const hasMax = el.max !== '' && Number.isFinite(Number(el.max));
    let clamped = n;
    if (hasMin) clamped = Math.max(Number(el.min), clamped);
    if (hasMax) clamped = Math.min(Number(el.max), clamped);
    if (clamped !== n) {
      el.value = String(clamped);
    }
  }

  function uxInstallSafeNumberInputs() {
    if (global._uxSafeNumInstalled) return;
    global._uxSafeNumInstalled = true;

    // Pressing Enter inside any <input type="number"> commits cleanly via change
    document.addEventListener('keydown', (e) => {
      const el = e.target;
      if (e.key === 'Enter' && el && el.tagName === 'INPUT' && el.type === 'number') {
        uxSanitizeNumberOnCommit(el);
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, true);

    // Clamp min/max ONLY on blur (never mid-typing during oninput)
    document.addEventListener('blur', (e) => {
      const el = e.target;
      if (el && el.tagName === 'INPUT' && el.type === 'number') {
        uxSanitizeNumberOnCommit(el);
      }
    }, true);
  }

  // ===========================================================================
  // UX 4: Auto-update Slab DL from thickness (24 * thickCm)
  // ===========================================================================
  function uxCalcSlabAutoDL(thickM) {
    const tM = Math.max(0, Number(thickM) || 0);
    return Math.round(24 * (tM * 100));
  }

  function uxOnSlabThickChange(skipSave) {
    const thickEl = document.getElementById('slab-thick');
    const dlEl = document.getElementById('slab-dl');
    const hintEl = document.getElementById('slab-dl-hint');
    if (!thickEl || !dlEl) return;

    const typeEl = document.getElementById('slab-type');
    const modeRaw = typeEl ? (typeEl.value.split('|')[4] || 'auto') : 'auto';
    const rawVal = parseFloat(thickEl.value);
    const thickM = modeRaw === 'roof' ? 0 : (Number.isFinite(rawVal) && rawVal >= 0 ? rawVal : 0.10);
    const newAutoDl = uxCalcSlabAutoDL(thickM);

    const prevThickM = thickEl.dataset.prevThickM !== undefined ? parseFloat(thickEl.dataset.prevThickM) : thickM;
    const prevAutoDl = uxCalcSlabAutoDL(Number.isFinite(prevThickM) ? prevThickM : thickM);
    const curDl = parseFloat(dlEl.value);

    let nextDl = newAutoDl;
    let isDeltaShifted = false;
    if (modeRaw !== 'roof' && Number.isFinite(curDl) && Math.abs(curDl - prevAutoDl) > 1) {
      nextDl = Math.max(0, Math.round(curDl + (newAutoDl - prevAutoDl)));
      isDeltaShifted = true;
    }

    thickEl.dataset.prevThickM = String(thickM);
    dlEl.value = String(nextDl);
    if (hintEl) {
      const cm = (thickM * 100).toFixed(thickM * 100 % 1 === 0 ? 0 : 1);
      hintEl.textContent = modeRaw === 'roof'
        ? 'หลังคา = 0 กก./ม²'
        : (isDeltaShifted ? `ปรับ DL ตามความหนาอัตโนมัติ (${cm} ซม.)` : `= 24 × ${cm} ซม.`);
    }
    if (!skipSave && typeof saveFloorMemory === 'function') {
      saveFloorMemory();
    }
  }

  // ===========================================================================
  // UX 2: Single-Click Column Size Bar (#ux-col-bar) with 5 Scopes & Live Count
  // ===========================================================================
  function uxGetColumnScopeIndices(colIdx, scope) {
    if (typeof columns === 'undefined' || !Array.isArray(columns)) return [];
    const base = columns[colIdx];
    if (!base) return [];
    const out = [];
    for (let idx = 0; idx < columns.length; idx++) {
      const c = columns[idx];
      if (!c) continue;
      if (scope === 'single') {
        if (idx === colIdx) out.push(idx);
      } else if (scope === 'stack') {
        if (c.i === base.i && c.j === base.j) out.push(idx);
      } else if (scope === 'floor') {
        if (c.floor === base.floor) out.push(idx);
      } else if (scope === 'building') {
        out.push(idx);
      } else if (scope === 'sameType') {
        if (String(c.tag || '') === String(base.tag || '')) out.push(idx);
      }
    }
    return out;
  }

  function uxUpdateColScopeCount() {
    const scopeEl = document.getElementById('ux-col-scope');
    const countEl = document.getElementById('ux-col-count');
    if (!scopeEl || uxState.selectedColIdx < 0) return;

    const c = (typeof columns !== 'undefined' && columns[uxState.selectedColIdx]) ? columns[uxState.selectedColIdx] : null;
    const tag = c ? (c.tag || 'C1') : 'C1';
    const nSingle = uxGetColumnScopeIndices(uxState.selectedColIdx, 'single').length;
    const nStack = uxGetColumnScopeIndices(uxState.selectedColIdx, 'stack').length;
    const nFloor = uxGetColumnScopeIndices(uxState.selectedColIdx, 'floor').length;
    const nBldg = uxGetColumnScopeIndices(uxState.selectedColIdx, 'building').length;
    const nSame = uxGetColumnScopeIndices(uxState.selectedColIdx, 'sameType').length;

    const labels = {
      single: `เฉพาะต้นนี้ (${nSingle} ต้น)`,
      stack: `แนวนี้ทุกชั้น (${nStack} ต้น)`,
      floor: `ทุกต้นในชั้นนี้ (${nFloor} ต้น)`,
      building: `ทุกต้นทั้งอาคาร (${nBldg} ต้น)`,
      sameType: `เฉพาะต้นที่เป็น Type เดียวกัน ${tag} (${nSame} ต้น)`
    };
    Array.from(scopeEl.options).forEach((opt) => {
      if (labels[opt.value]) opt.textContent = labels[opt.value];
    });

    if (countEl) {
      const matched = uxGetColumnScopeIndices(uxState.selectedColIdx, scopeEl.value || 'single');
      countEl.textContent = `กระทบ ${matched.length} ต้น`;
    }
  }

  function uxHideColumnBar(redraw) {
    uxState.selectedColIdx = -1;
    const bar = document.getElementById('ux-col-bar');
    if (bar) bar.classList.add('hidden');
    if (redraw && typeof draw === 'function') draw();
  }

  function uxSelectColumnForEdit(colIdx) {
    if (typeof columns === 'undefined' || !columns[colIdx]) {
      uxHideColumnBar(false);
      return;
    }
    if (typeof hideFootingCtxBar === 'function') hideFootingCtxBar(false);
    uxState.multiKind = null;
    uxState.multiIndices.clear();
    const mbar = document.getElementById('ux-multi-bar');
    if (mbar) mbar.classList.add('hidden');

    uxState.selectedColIdx = colIdx;
    const c = columns[colIdx];
    const bar = document.getElementById('ux-col-bar');
    if (!bar) return;

    const gX = (typeof getGridLabelX === 'function') ? getGridLabelX(c.i) : (c.i + 1);
    const gY = (typeof getGridLabelY === 'function') ? getGridLabelY(c.j) : (c.j + 1);
    const flLbl = c.floor === 0 ? 'ตอม่อ' : `ชั้น ${c.floor}`;
    const titleEl = document.getElementById('ux-col-title');
    if (titleEl) titleEl.textContent = `เสา ${c.tag || 'C1'} (${gY}-${gX} · ${flLbl})`;

    const wEl = document.getElementById('ux-col-w');
    const dEl = document.getElementById('ux-col-d');
    if (wEl) wEl.value = String(Math.round((Number(c.w) || 0.20) * 100));
    if (dEl) dEl.value = String(Math.round((Number(c.d) || 0.20) * 100));

    uxUpdateColScopeCount();
    bar.classList.remove('hidden');
    if (typeof draw === 'function') draw();
  }

  function uxApplyColumnSize() {
    if (uxState.selectedColIdx < 0 || !columns[uxState.selectedColIdx]) return;
    const wEl = document.getElementById('ux-col-w');
    const dEl = document.getElementById('ux-col-d');
    const scopeEl = document.getElementById('ux-col-scope');
    if (!wEl || !dEl || !scopeEl) return;

    const wCm = Math.max(10, Math.min(200, Math.round(parseFloat(wEl.value) || 20)));
    const dCm = Math.max(10, Math.min(200, Math.round(parseFloat(dEl.value) || 20)));
    wEl.value = String(wCm);
    dEl.value = String(dCm);

    const scope = scopeEl.value || 'single';
    const indices = uxGetColumnScopeIndices(uxState.selectedColIdx, scope);
    if (indices.length === 0) return;

    if (typeof pushHistory === 'function') {
      pushHistory(`เปลี่ยนขนาดเสา ${wCm}×${dCm} ซม. (${indices.length} ต้น)`);
    }
    const wM = wCm / 100;
    const dM = dCm / 100;
    const sizeStr = `${wM.toFixed(2)}x${dM.toFixed(2)}`;
    for (let k = 0; k < indices.length; k++) {
      const col = columns[indices[k]];
      if (!col) continue;
      col.w = wM;
      col.d = dM;
      col.size = sizeStr;
    }

    if (typeof saveState === 'function') saveState();
    if (typeof updateAll === 'function') updateAll();
    uxUpdateColScopeCount();
    _uxToast(`อัปเดตขนาดเสา ${wCm}×${dCm} ซม. สำเร็จ ${indices.length} ต้น`);
  }

  // ===========================================================================
  // UX 3: Multi-Select (Ctrl+Click & Mobile Toggle) + Batch Type Change Bar
  // ===========================================================================
  function uxSyncMultiToggleBtn() {
    const btn = document.getElementById('ux-btn-multiselect');
    if (!btn) return;
    btn.className = uxState.multiMode
      ? 'px-2.5 py-1 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white font-black transition shrink-0 whitespace-nowrap shadow'
      : 'px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-600 font-bold transition shrink-0 whitespace-nowrap';
    btn.textContent = uxState.multiMode ? '☑ โหมดเลือกหลายชิ้น: เปิด' : '☑ เลือกหลายชิ้น';
  }

  function uxToggleMultiSelectMode(force) {
    uxState.multiMode = (typeof force === 'boolean') ? force : !uxState.multiMode;
    uxSyncMultiToggleBtn();
    if (uxState.multiMode) {
      uxHideColumnBar(false);
      if (typeof hideFootingCtxBar === 'function') hideFootingCtxBar(false);
      _uxToast('โหมดเลือกหลายชิ้นเปิดอยู่ — แตะ/คลิก เสา คาน พื้น หรือฐานรากได้หลายชิ้น');
    } else if (uxState.multiIndices.size === 0) {
      uxRenderMultiBar();
    }
    if (typeof draw === 'function') draw();
  }

  function uxClearSelection(redraw) {
    uxState.selectedColIdx = -1;
    uxState.multiKind = null;
    uxState.multiIndices.clear();
    const cbar = document.getElementById('ux-col-bar');
    if (cbar) cbar.classList.add('hidden');
    const mbar = document.getElementById('ux-multi-bar');
    if (mbar) mbar.classList.add('hidden');
    if (redraw && typeof draw === 'function') draw();
  }

  function uxPopulateMultiPresetSelect(kind) {
    const target = document.getElementById('ux-multi-preset');
    if (!target) return;
    const srcMap = {
      column: 'col-type',
      beam: 'beam-type',
      slab: 'slab-type',
      footing: 'footing-type'
    };
    const src = document.getElementById(srcMap[kind]);
    if (!src) {
      target.innerHTML = '';
      return;
    }
    target.innerHTML = src.innerHTML;
    target.value = src.value;
  }

  function uxRenderMultiBar() {
    const bar = document.getElementById('ux-multi-bar');
    if (!bar) return;
    const count = uxState.multiIndices.size;
    if (!uxState.multiKind || count === 0 || (typeof viewMode !== 'undefined' && viewMode !== '2d')) {
      bar.classList.add('hidden');
      return;
    }
    const kindThai = {
      column: ['เสา', 'ต้น'],
      beam: ['คาน', 'ตัว'],
      slab: ['พื้น', 'แผ่น'],
      footing: ['ฐานราก', 'ฐาน']
    }[uxState.multiKind] || ['ชิ้นส่วน', 'ชิ้น'];

    const titleEl = document.getElementById('ux-multi-title');
    if (titleEl) titleEl.textContent = `เลือก${kindThai[0]} ${count} ${kindThai[1]}`;

    if (bar.dataset.loadedKind !== uxState.multiKind) {
      uxPopulateMultiPresetSelect(uxState.multiKind);
      bar.dataset.loadedKind = uxState.multiKind;
    }
    bar.classList.remove('hidden');
  }

  function uxApplyMultiSelectChange() {
    const kind = uxState.multiKind;
    const indices = Array.from(uxState.multiIndices);
    const sel = document.getElementById('ux-multi-preset');
    if (!kind || indices.length === 0 || !sel || !sel.value) return;

    const val = sel.value;
    if (typeof pushHistory === 'function') {
      pushHistory(`เปลี่ยนเบอร์${kind}พร้อมกัน (${indices.length} ชิ้น)`);
    }

    if (kind === 'column') {
      const [tag, wStr, dStr, color] = val.split('|');
      const w = parseFloat(wStr) || 0.20;
      const d = parseFloat(dStr) || 0.20;
      const size = `${w.toFixed(2)}x${d.toFixed(2)}`;
      indices.forEach((idx) => {
        const c = columns[idx];
        if (!c) return;
        c.tag = tag;
        c.w = w;
        c.d = d;
        c.size = size;
        if (color) c.color = color;
      });
    } else if (kind === 'beam') {
      const [tag, wStr, dStr, color] = val.split('|');
      const w = parseFloat(wStr) || 0.20;
      const d = parseFloat(dStr) || 0.40;
      const size = `${w.toFixed(2)}x${d.toFixed(2)}`;
      indices.forEach((idx) => {
        const b = beams[idx];
        if (!b) return;
        b.tag = tag;
        b.w = w;
        b.d = d;
        b.size = size;
        if (color) b.color = color;
      });
    } else if (kind === 'slab') {
      const [tag, thickStr, fill, textCol, modeRaw, elevStr] = val.split('|');
      const mode = modeRaw || 'auto';
      const thick = mode === 'roof' ? 0 : (parseFloat(thickStr) || 0.10);
      const elevOffset = parseFloat(elevStr) || 0;
      const autoDl = uxCalcSlabAutoDL(thick);
      indices.forEach((idx) => {
        const s = slabs[idx];
        if (!s) return;
        s.tag = tag;
        s.thick = thick;
        s.dl = autoDl;
        if (fill) s.fill = fill;
        if (textCol) s.textCol = textCol;
        s.mode = mode;
        s.elevOffset = elevOffset;
      });
    } else if (kind === 'footing') {
      const [tag, wStr, lStr, dStr, pilesStr, pileSize] = val.split('|');
      const w = parseFloat(wStr) || 0.50;
      const l = parseFloat(lStr) || 0.50;
      const d = parseFloat(dStr) || 0.60;
      const pileCount = parseInt(pilesStr, 10) || 0;
      const size = `${w.toFixed(2)}x${l.toFixed(2)}x${d.toFixed(2)}`;
      indices.forEach((idx) => {
        const f = footings[idx];
        if (!f) return;
        f.tag = tag;
        f.w = w;
        f.l = l;
        f.d = d;
        f.size = size;
        f.pileCount = pileCount;
        f.pileSize = pileSize || '';
        if (pileCount > 0 && !f.pileLen) f.pileLen = 21;
      });
    }

    if (typeof saveState === 'function') saveState();
    if (typeof updateAll === 'function') updateAll();
    const tagOut = val.split('|')[0];
    _uxToast(`เปลี่ยนเบอร์เป็น ${tagOut} สำเร็จ ${indices.length} ชิ้น`);
  }

  function _uxPointToSegDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-6) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function _uxHitTestElement(mx, my) {
    if (typeof getGridCoords !== 'function') return null;
    const { xs, ys } = getGridCoords();
    const fl = (typeof currentFloor !== 'undefined') ? currentFloor : 0;

    // 1) Footing (on floor 0)
    if (fl === 0 && Array.isArray(global._footingHitBoxes)) {
      const hb = global._footingHitBoxes.find((h) => mx >= h.x0 && mx <= h.x1 && my >= h.y0 && my <= h.y1);
      if (hb && footings[hb.idx]) return { kind: 'footing', idx: hb.idx };
    }

    // 2) Column on current floor (near grid node)
    if (Array.isArray(columns)) {
      let bestIdx = -1, bestD = 24;
      for (let idx = 0; idx < columns.length; idx++) {
        const c = columns[idx];
        if (!c || c.floor !== fl) continue;
        const cx = xs[c.i];
        const cy = ys[c.j];
        if (cx == null || cy == null) continue;
        const d = Math.hypot(mx - cx, my - cy);
        if (d < bestD) { bestD = d; bestIdx = idx; }
      }
      if (bestIdx >= 0) return { kind: 'column', idx: bestIdx };
    }

    // 3) Beam on current floor
    if (fl >= 1 && Array.isArray(beams)) {
      let bestIdx = -1, bestD = 14;
      for (let idx = 0; idx < beams.length; idx++) {
        const b = beams[idx];
        if (!b || b.floor !== fl || !b.start || !b.end) continue;
        const x1 = xs[b.start.i], y1 = ys[b.start.j];
        const x2 = xs[b.end.i], y2 = ys[b.end.j];
        if (x1 == null || y1 == null || x2 == null || y2 == null) continue;
        const d = _uxPointToSegDist(mx, my, x1, y1, x2, y2);
        if (d < bestD) { bestD = d; bestIdx = idx; }
      }
      if (bestIdx >= 0) return { kind: 'beam', idx: bestIdx };
    }

    // 4) Slab on current floor
    if (fl >= 1 && Array.isArray(slabs)) {
      for (let idx = 0; idx < slabs.length; idx++) {
        const s = slabs[idx];
        if (!s || s.floor !== fl) continue;
        const x0 = xs[s.i], x1 = xs[s.i + 1];
        const y0 = ys[s.j], y1 = ys[s.j + 1];
        if (x0 == null || x1 == null || y0 == null || y1 == null) continue;
        if (mx >= Math.min(x0, x1) && mx <= Math.max(x0, x1) &&
            my >= Math.min(y0, y1) && my <= Math.max(y0, y1)) {
          return { kind: 'slab', idx };
        }
      }
    }

    return null;
  }

  function uxHandleCanvasClick(e, mx, my) {
    if (typeof viewMode !== 'undefined' && viewMode !== '2d') return false;
    const isMulti = !!(e && (e.ctrlKey || e.metaKey)) || uxState.multiMode;

    if (isMulti) {
      const hit = _uxHitTestElement(mx, my);
      if (!hit) {
        if (!uxState.multiMode) uxClearSelection(true);
        return true;
      }
      uxHideColumnBar(false);
      if (typeof hideFootingCtxBar === 'function') hideFootingCtxBar(false);

      if (uxState.multiKind !== hit.kind) {
        uxState.multiKind = hit.kind;
        uxState.multiIndices.clear();
      }
      if (uxState.multiIndices.has(hit.idx)) {
        uxState.multiIndices.delete(hit.idx);
        if (uxState.multiIndices.size === 0) uxState.multiKind = null;
      } else {
        uxState.multiIndices.add(hit.idx);
      }
      uxRenderMultiBar();
      if (typeof draw === 'function') draw();
      return true;
    }

    // Normal Select tool (V): click a column to open floating Column Size Bar (UX 2)
    if (typeof currentTool !== 'undefined' && currentTool === 'select') {
      const hit = _uxHitTestElement(mx, my);
      if (hit && hit.kind === 'column') {
        uxSelectColumnForEdit(hit.idx);
        return true;
      }
      // If clicked empty space or non-column, hide column bar (let footing handler run if footing)
      if (!hit || hit.kind !== 'column') {
        uxHideColumnBar(false);
      }
    }
    return false;
  }

  function uxDrawSelectionOverlay(ctx, xs, ys, scale) {
    if (!ctx || !xs || !ys) return;
    const fl = (typeof currentFloor !== 'undefined') ? currentFloor : 0;

    ctx.save();
    // Highlight single selected column (#ux-col-bar)
    if (uxState.selectedColIdx >= 0 && Array.isArray(columns) && columns[uxState.selectedColIdx]) {
      const c = columns[uxState.selectedColIdx];
      if (c.floor === fl && xs[c.i] != null && ys[c.j] != null) {
        const cx = xs[c.i], cy = ys[c.j];
        const r = Math.max(16, (Math.max(c.w || 0.2, c.d || 0.2) * scale) * 0.72);
        ctx.strokeStyle = '#0284c7';
        ctx.fillStyle = 'rgba(14, 165, 233, 0.20)';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Highlight multi-selected items (#ux-multi-bar)
    if (uxState.multiKind && uxState.multiIndices.size > 0) {
      ctx.strokeStyle = '#06b6d4';
      ctx.fillStyle = 'rgba(6, 182, 212, 0.20)';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);

      uxState.multiIndices.forEach((idx) => {
        if (uxState.multiKind === 'column' && columns[idx] && columns[idx].floor === fl) {
          const c = columns[idx];
          const cx = xs[c.i], cy = ys[c.j];
          if (cx == null || cy == null) return;
          const r = Math.max(16, (Math.max(c.w || 0.2, c.d || 0.2) * scale) * 0.75);
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (uxState.multiKind === 'footing' && fl === 0 && footings[idx]) {
          const f = footings[idx];
          const cx = xs[f.i], cy = ys[f.j];
          if (cx == null || cy == null) return;
          const hw = Math.max(18, ((f.w || 0.8) * scale) / 2 + 5);
          const hl = Math.max(18, ((f.l || 0.8) * scale) / 2 + 5);
          ctx.fillRect(cx - hw, cy - hl, hw * 2, hl * 2);
          ctx.strokeRect(cx - hw, cy - hl, hw * 2, hl * 2);
        } else if (uxState.multiKind === 'beam' && beams[idx] && beams[idx].floor === fl) {
          const b = beams[idx];
          const x1 = xs[b.start.i], y1 = ys[b.start.j];
          const x2 = xs[b.end.i], y2 = ys[b.end.j];
          if (x1 == null || y1 == null || x2 == null || y2 == null) return;
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.lineWidth = 3;
        } else if (uxState.multiKind === 'slab' && slabs[idx] && slabs[idx].floor === fl) {
          const s = slabs[idx];
          const x0 = xs[s.i], x1 = xs[s.i + 1];
          const y0 = ys[s.j], y1 = ys[s.j + 1];
          if (x0 == null || x1 == null || y0 == null || y1 == null) return;
          const rx = Math.min(x0, x1) + 4, ry = Math.min(y0, y1) + 4;
          const rw = Math.abs(x1 - x0) - 8, rh = Math.abs(y1 - y0) - 8;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
        }
      });
    }
    ctx.restore();
  }

  // Clear multi-select / column bar on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (uxState.selectedColIdx >= 0 || uxState.multiIndices.size > 0) {
        uxClearSelection(true);
      }
    }
  });

  // Boot safe number input listeners
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      uxInstallSafeNumberInputs();
      uxOnSlabThickChange(true);
    });
  } else {
    uxInstallSafeNumberInputs();
    uxOnSlabThickChange(true);
  }

  // Expose classic globals
  global.uxState = uxState;
  global.uxSanitizeNumberOnCommit = uxSanitizeNumberOnCommit;
  global.uxCalcSlabAutoDL = uxCalcSlabAutoDL;
  global.uxOnSlabThickChange = uxOnSlabThickChange;
  global.uxGetColumnScopeIndices = uxGetColumnScopeIndices;
  global.uxUpdateColScopeCount = uxUpdateColScopeCount;
  global.uxSelectColumnForEdit = uxSelectColumnForEdit;
  global.uxHideColumnBar = uxHideColumnBar;
  global.uxApplyColumnSize = uxApplyColumnSize;
  global.uxToggleMultiSelectMode = uxToggleMultiSelectMode;
  global.uxClearSelection = uxClearSelection;
  global.uxApplyMultiSelectChange = uxApplyMultiSelectChange;
  global.uxHandleCanvasClick = uxHandleCanvasClick;
  global.uxDrawSelectionOverlay = uxDrawSelectionOverlay;
})(window);
