// =============================================================================
// core/bim-inspector.js — Sprint 6 BIM Inspection Upgrades (v11.06)
//   1) Model Sanity Strip (per-level counts + floating / duplicate / short checks)
//   2) 3D Analysis Layer Toggles (D/C, M3, V2, Fy sprites on WebGL 3D scene)
//   3) Beam Inspector + Section Card (synced x-axis FBD / V2 / M3 / δ + probe)
// Classic <script> (NO ES modules, offline/file:// & GitHub Pages compatible)
// ZERO mutation to calculateBOQ() / core/rc-design.js
// =============================================================================
(function initBimInspectorModule() {
  'use strict';

  function _esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _gridPos(arr) {
    const out = [0];
    if (Array.isArray(arr)) {
      arr.forEach(v => out.push(out[out.length - 1] + (Number(v) || 0)));
    }
    return out;
  }

  function _floorLabel(fl) {
    const rf = (typeof getRoofFloor === 'function') ? getRoofFloor() : 3;
    if (fl === 0) return 'F0';
    if (fl >= rf) return 'RF';
    return `F${fl}`;
  }

  // ===========================================================================
  // 1) MODEL SANITY STRIP — computeModelSanityReport() & UI
  // ===========================================================================
  function computeModelSanityReport() {
    const fList = (typeof footings !== 'undefined' && Array.isArray(footings)) ? footings : [];
    const cList = (typeof columns !== 'undefined' && Array.isArray(columns)) ? columns : [];
    const bList = (typeof beams !== 'undefined' && Array.isArray(beams)) ? beams : [];
    const sbList = (typeof secondaryBeams !== 'undefined' && Array.isArray(secondaryBeams)) ? secondaryBeams : [];
    const sList = (typeof slabs !== 'undefined' && Array.isArray(slabs)) ? slabs : [];
    const stList = (typeof stairs !== 'undefined' && Array.isArray(stairs)) ? stairs : [];

    const gx = _gridPos(typeof gridX !== 'undefined' ? gridX : []);
    const gy = _gridPos(typeof gridY !== 'undefined' ? gridY : []);

    // Per-level counts
    const byLevel = {};
    const ensureLvl = (fl) => {
      const k = Number(fl) || 0;
      if (!byLevel[k]) byLevel[k] = { floor: k, label: _floorLabel(k), footings: 0, columns: 0, beams: 0, secBeams: 0, slabs: 0, stairs: 0 };
      return byLevel[k];
    };

    fList.forEach(() => { ensureLvl(0).footings++; });
    cList.forEach(c => { ensureLvl(c.floor).columns++; });
    bList.forEach(b => { ensureLvl(b.floor).beams++; });
    sbList.forEach(sb => { ensureLvl(sb.floor).secBeams++; });
    sList.forEach(s => { ensureLvl(s.floor).slabs++; });
    stList.forEach(st => { ensureLvl(st.floor).stairs++; });

    const floating = [];
    const duplicate = [];
    const shortItems = [];

    // Helper maps for topology checks
    const footSet = new Set();
    const colSet = new Set();
    const beamKeySet = new Set();
    const slabSet = new Set();

    fList.forEach((f, idx) => {
      const k = `${f.i}_${f.j}`;
      if (footSet.has(k)) {
        duplicate.push(`ฐานรากซ้ำที่ (${f.i},${f.j}) #${idx + 1}`);
      } else {
        footSet.add(k);
      }
    });

    cList.forEach((c, idx) => {
      const k = `${c.floor}_${c.i}_${c.j}`;
      if (colSet.has(k)) {
        duplicate.push(`เสาซ้ำ ${c.tag || 'C'} ชั้น ${_floorLabel(c.floor)} (${c.i},${c.j}) #${idx + 1}`);
      } else {
        colSet.add(k);
      }
    });

    // Helper: check if a beam passes through/near grid point (px, pz) on floor fl
    const hasSupportBeamAt = (fl, px, pz) => {
      for (let i = 0; i < bList.length; i++) {
        const b = bList[i];
        if (!b || Number(b.floor) !== fl || !b.start || !b.end) continue;
        const x1 = gx[b.start.i], z1 = gy[b.start.j];
        const x2 = gx[b.end.i], z2 = gy[b.end.j];
        if (x1 == null || z1 == null || x2 == null || z2 == null) continue;
        const dx = x2 - x1, dz = z2 - z1;
        const l2 = dx * dx + dz * dz;
        if (l2 < 1e-6) continue;
        const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / l2));
        if (Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz)) <= 0.25) return true;
      }
      return false;
    };

    // Floating columns: floor >= 1 without column below, pedestal/footing below (for F1), or supporting beam at base
    cList.forEach(c => {
      const fl = Number(c.floor) || 0;
      if (fl >= 1) {
        const hasColBelow = colSet.has(`${fl - 1}_${c.i}_${c.j}`) || (fl === 1 && footSet.has(`${c.i}_${c.j}`));
        if (!hasColBelow) {
          const px = gx[c.i], pz = gy[c.j];
          const onBeam = (px != null && pz != null) ? hasSupportBeamAt(fl, px, pz) : false;
          if (!onBeam) {
            floating.push(`เสาหลุดลอย ${c.tag || 'C'} ชั้น ${_floorLabel(fl)} (${c.i},${c.j})`);
          }
        }
      }
    });

    // Duplicate & Short primary beams
    bList.forEach((b, idx) => {
      if (!b || !b.start || !b.end) return;
      const a = `${b.start.i}_${b.start.j}`;
      const e = `${b.end.i}_${b.end.j}`;
      const k = `${b.floor}|${a < e ? a + '-' + e : e + '-' + a}`;
      if (beamKeySet.has(k)) {
        duplicate.push(`คานซ้ำ ${b.tag || 'B'} ชั้น ${_floorLabel(b.floor)} #${idx + 1}`);
      } else {
        beamKeySet.add(k);
      }
      const x1 = gx[b.start.i], z1 = gy[b.start.j];
      const x2 = gx[b.end.i], z2 = gy[b.end.j];
      const len = (x1 != null && z1 != null && x2 != null && z2 != null)
        ? Math.hypot(x2 - x1, z2 - z1)
        : (Number(b.length) || 0);
      if (len < 0.50) {
        shortItems.push(`คานสั้น ${b.tag || 'B'} ชั้น ${_floorLabel(b.floor)} (${len.toFixed(2)} ม.)`);
      }
    });

    // Floating & Short secondary beams
    sbList.forEach((sb, idx) => {
      const fl = Number(sb.floor) || 1;
      const x1 = Number(sb.x1), z1 = Number(sb.y1);
      const x2 = Number(sb.x2), z2 = Number(sb.y2);
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.50) {
        shortItems.push(`คานซอยสั้น ${sb.tag || 'SB'} ชั้น ${_floorLabel(fl)} (${len.toFixed(2)} ม.)`);
      }
      if (!hasSupportBeamAt(fl, x1, z1) || !hasSupportBeamAt(fl, x2, z2)) {
        floating.push(`คานซอยปลายไม่ฝากคาน ${sb.tag || 'SB'} ชั้น ${_floorLabel(fl)} #${idx + 1}`);
      }
    });

    // Duplicate & Short slabs
    sList.forEach((s, idx) => {
      const k = `${s.floor}_${s.i}_${s.j}`;
      if (slabSet.has(k)) {
        duplicate.push(`พื้นซ้ำ ${s.tag || 'S'} ชั้น ${_floorLabel(s.floor)} #${idx + 1}`);
      } else {
        slabSet.add(k);
      }
      const w = Number(s.w) || (gx[s.i + 1] != null && gx[s.i] != null ? Math.abs(gx[s.i + 1] - gx[s.i]) : 1);
      const h = Number(s.h) || (gy[s.j + 1] != null && gy[s.j] != null ? Math.abs(gy[s.j + 1] - gy[s.j]) : 1);
      if (Math.min(w, h) < 0.50) {
        shortItems.push(`พื้นแคบ ${s.tag || 'S'} ชั้น ${_floorLabel(s.floor)} (${w.toFixed(2)}×${h.toFixed(2)} ม.)`);
      }
    });

    const levels = Object.values(byLevel).sort((a, b) => a.floor - b.floor);
    return {
      levels,
      floating,
      duplicate,
      shortItems,
      issueCount: floating.length + duplicate.length + shortItems.length
    };
  }

  let _sanityPopOpen = false;
  function bimToggleSanityDetails(forceOpen) {
    _sanityPopOpen = (typeof forceOpen === 'boolean') ? forceOpen : !_sanityPopOpen;
    const pop = document.getElementById('bim-sanity-popover');
    if (pop) pop.classList.toggle('hidden', !_sanityPopOpen);
  }

  function bimRefreshSanityStrip() {
    const strip = document.getElementById('bim-sanity-strip');
    if (!strip) return;
    const r = computeModelSanityReport();

    const lvlHtml = r.levels.map(l => {
      const parts = [];
      if (l.footings) parts.push(`${l.footings}F`);
      if (l.columns) parts.push(`${l.columns}C`);
      if (l.beams) parts.push(`${l.beams}B`);
      if (l.secBeams) parts.push(`${l.secBeams}SB`);
      if (l.slabs) parts.push(`${l.slabs}S`);
      if (l.stairs) parts.push(`${l.stairs}ST`);
      return `<span class="px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-700 text-slate-200 font-mono text-[10px] shrink-0 whitespace-nowrap"><b class="text-sky-300">${_esc(l.label)}:</b> ${parts.join('/') || '0'}</span>`;
    }).join('');

    const badge = (label, cnt, warnCls) => cnt > 0
      ? `<button type="button" onclick="bimToggleSanityDetails()" class="px-1.5 py-0.5 rounded font-bold text-[10px] shrink-0 whitespace-nowrap ${warnCls} transition">⚠ ${label} ${cnt}</button>`
      : `<span class="px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-700/50 text-emerald-300 font-semibold text-[10px] shrink-0 whitespace-nowrap">✓ ${label} 0</span>`;

    strip.innerHTML =
      `<div class="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto whitespace-nowrap pr-1">` +
      `<span class="text-[10px] font-bold text-slate-400 shrink-0 whitespace-nowrap">🩺 Sanity:</span>` +
      lvlHtml +
      `</div>` +
      `<div class="flex items-center gap-1 shrink-0 pl-1.5 border-l border-slate-700/80 whitespace-nowrap">` +
      badge('หลุดลอย', r.floating.length, 'bg-rose-600 hover:bg-rose-500 text-white') +
      badge('ซ้ำ', r.duplicate.length, 'bg-amber-500 hover:bg-amber-400 text-slate-950') +
      badge('สั้น', r.shortItems.length, 'bg-orange-500 hover:bg-orange-400 text-white') +
      `</div>`;

    const pop = document.getElementById('bim-sanity-popover');
    if (pop) {
      if (r.issueCount === 0) {
        pop.innerHTML = '<div class="text-emerald-300 font-bold text-[11px]">✓ โมเดลผ่านการตรวจเบื้องต้นครบถ้วน (ไม่พบชิ้นส่วนหลุดลอย / ซ้ำ / สั้น)</div>';
      } else {
        const sec = (title, items, cls) => items.length === 0 ? '' :
          `<div class="mt-1.5"><div class="font-bold text-[10.5px] ${cls}">${title} (${items.length})</div>` +
          `<ul class="list-disc pl-4 text-[10px] text-slate-200 space-y-0.5 mt-0.5">${items.slice(0, 12).map(x => `<li>${_esc(x)}</li>`).join('')}</ul></div>`;
        pop.innerHTML =
          `<div class="flex items-center justify-between border-b border-slate-700 pb-1 mb-1">` +
          `<span class="font-bold text-amber-300 text-[11px]">🩺 รายการตรวจโมเดลก่อน BOQ (${r.issueCount} จุด)</span>` +
          `<button type="button" onclick="bimToggleSanityDetails(false)" class="text-slate-400 hover:text-white font-bold px-1">✕</button>` +
          `</div>` +
          sec('ชิ้นส่วนหลุดลอย (Floating)', r.floating, 'text-rose-400') +
          sec('ชิ้นส่วนซ้ำ (Duplicate)', r.duplicate, 'text-amber-300') +
          sec('ชิ้นส่วนสั้นกว่า 0.50 ม. (Short)', r.shortItems, 'text-orange-300');
      }
    }
    return r;
  }

  // ===========================================================================
  // 2) 3D ANALYSIS LAYER TOGGLES (D/C, M3, V2, Fy) + LEGEND + DISPLAY MODE (v11.09)
  // ===========================================================================
  const bim3DLayerState = {
    dc: false,
    m3: false,
    v2: false,
    fy: false,
    displayMode: 'solid', // 'solid' | 'diagram'
    primaryLayer: 'dc'
  };

  function _disposeOverlayGroup(grp) {
    if (!grp) return;
    grp.traverse(obj => {
      if (obj.material) {
        if (obj.material.map) { try { obj.material.map.dispose(); } catch (_) {} }
        try { obj.material.dispose(); } catch (_) {}
      }
      if (obj.geometry) { try { obj.geometry.dispose(); } catch (_) {} }
    });
    if (grp.parent) grp.parent.remove(grp);
  }

  function _lerp(a, b, t) {
    return a + (b - a) * Math.max(0, Math.min(1, t));
  }

  function _hexToRgb(hex) {
    const n = parseInt(String(hex).replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function _lerpHex(hexA, hexB, t) {
    const a = _hexToRgb(hexA);
    const b = _hexToRgb(hexB);
    const r = Math.round(_lerp(a[0], b[0], t));
    const g = Math.round(_lerp(a[1], b[1], t));
    const bl = Math.round(_lerp(a[2], b[2], t));
    return (r << 16) | (g << 8) | bl;
  }

  function _evalDCColorInt(dc) {
    if (dc <= 0.85) return _lerpHex('#10b981', '#22c55e', dc / 0.85);
    if (dc <= 1.0) return _lerpHex('#f59e0b', '#f97316', (dc - 0.85) / 0.15);
    return _lerpHex('#ef4444', '#9f1239', Math.min(1, (dc - 1.0) / 0.5));
  }

  // Diverging Blue -> White -> Red for signed values (M3 / V2)
  function _evalDivergingColorInt(val, absMax) {
    const m = Math.max(0.001, Number(absMax) || 1);
    const norm = Math.max(-1, Math.min(1, (Number(val) || 0) / m));
    if (norm < 0) return _lerpHex('#f8fafc', '#2563eb', -norm);
    return _lerpHex('#f8fafc', '#dc2626', norm);
  }

  function _evalFyColorInt(fy) {
    if (fy <= 2400) return 0x0284c7; // SR24
    if (fy <= 4000) return 0x0d9488; // SD40
    return 0x7c3aed;                // SD50
  }

  function _beamDisplayId(b, idx) {
    const raw = (b && (b.label || b.name || b.id)) ? String(b.label || b.name || b.id).trim() : '';
    if (raw) return raw.replace(/^b_/i, 'B');
    return `B${idx + 1}`;
  }

  function _getPrimaryActiveLayer(activeKeys) {
    if (!activeKeys || activeKeys.length === 0) return null;
    if (bim3DLayerState.primaryLayer && activeKeys.includes(bim3DLayerState.primaryLayer)) {
      return bim3DLayerState.primaryLayer;
    }
    return activeKeys[0];
  }

  function _makeSpriteBadge(THREE, text, bgHex, borderHex) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = bgHex;
    g.strokeStyle = borderHex;
    g.lineWidth = 4;
    g.beginPath();
    g.roundRect ? g.roundRect(4, 6, 248, 52, 12) : g.rect(4, 6, 248, 52);
    g.fill();
    g.stroke();
    g.fillStyle = '#ffffff';
    g.font = 'bold 24px monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 33);

    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(1.12, 0.28, 1);
    sp.renderOrder = 999;
    return sp;
  }

  function _makeFilledDiagramRibbon(THREE, x1, y0, z1, x2, z2, sampleVals, absMax, maxH, colorFn) {
    const n = sampleVals.length - 1;
    if (n < 1) return null;
    const positions = new Float32Array(n * 6 * 3);
    const colors = new Float32Array(n * 6 * 3);
    const basePts = [];
    const curvePts = [];
    const tmpColor = new THREE.Color();

    for (let s = 0; s <= n; s++) {
      const t = s / n;
      const x = _lerp(x1, x2, t);
      const z = _lerp(z1, z2, t);
      const h = (sampleVals[s] / Math.max(0.001, absMax)) * maxH;
      basePts.push(new THREE.Vector3(x, y0, z));
      curvePts.push(new THREE.Vector3(x, y0 + h, z));
    }

    let p = 0;
    for (let s = 0; s < n; s++) {
      const b0 = basePts[s], b1 = basePts[s + 1];
      const c0 = curvePts[s], c1 = curvePts[s + 1];
      tmpColor.setHex(colorFn(sampleVals[s]));
      const r0 = tmpColor.r, g0 = tmpColor.g, bl0 = tmpColor.b;
      tmpColor.setHex(colorFn(sampleVals[s + 1]));
      const r1 = tmpColor.r, g1 = tmpColor.g, bl1 = tmpColor.b;

      // Tri 1: b0, b1, c1
      positions[p] = b0.x; positions[p + 1] = b0.y; positions[p + 2] = b0.z;
      colors[p] = r0; colors[p + 1] = g0; colors[p + 2] = bl0; p += 3;
      positions[p] = b1.x; positions[p + 1] = b1.y; positions[p + 2] = b1.z;
      colors[p] = r1; colors[p + 1] = g1; colors[p + 2] = bl1; p += 3;
      positions[p] = c1.x; positions[p + 1] = c1.y; positions[p + 2] = c1.z;
      colors[p] = r1; colors[p + 1] = g1; colors[p + 2] = bl1; p += 3;

      // Tri 2: b0, c1, c0
      positions[p] = b0.x; positions[p + 1] = b0.y; positions[p + 2] = b0.z;
      colors[p] = r0; colors[p + 1] = g0; colors[p + 2] = bl0; p += 3;
      positions[p] = c1.x; positions[p + 1] = c1.y; positions[p + 2] = c1.z;
      colors[p] = r1; colors[p + 1] = g1; colors[p + 2] = bl1; p += 3;
      positions[p] = c0.x; positions[p + 1] = c0.y; positions[p + 2] = c0.z;
      colors[p] = r0; colors[p + 1] = g0; colors[p + 2] = bl0; p += 3;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 25;

    const lineGeo = new THREE.BufferGeometry().setFromPoints(curvePts);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.9 });
    const outline = new THREE.Line(lineGeo, lineMat);
    outline.renderOrder = 26;

    const wrap = new THREE.Group();
    wrap.add(mesh);
    wrap.add(outline);
    return wrap;
  }

  function bimRefresh3DLegend(stats, primaryLayer) {
    const el = document.getElementById('bim-3d-legend');
    if (!el) return;
    const activeKeys = ['dc', 'm3', 'v2', 'fy'].filter(k => bim3DLayerState[k]);
    const studioOpen = !!(window.r3dState && window.r3dState.mainActive);
    if (activeKeys.length === 0 || !studioOpen || !primaryLayer || !stats) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }

    const modeLabel = bim3DLayerState.displayMode === 'diagram' ? 'Diagram' : 'Solid';
    let title = 'D/C Ratio';
    let unit = '–';
    let gradient = 'linear-gradient(90deg, #10b981 0%, #f59e0b 55%, #e11d48 100%)';
    let minVal = stats.minDC, maxVal = stats.maxDC;
    let minId = stats.minDCId, maxId = stats.maxDCId;
    let fmt = (v) => Number(v).toFixed(2);
    let ticks = ['0.00', '0.85', '1.00+'];

    if (primaryLayer === 'm3') {
      title = 'Moment M3';
      unit = 't-m';
      gradient = 'linear-gradient(90deg, #2563eb 0%, #f8fafc 50%, #dc2626 100%)';
      minVal = stats.minM3; maxVal = stats.maxM3;
      minId = stats.minM3Id; maxId = stats.maxM3Id;
      fmt = (v) => (v > 0 ? '+' : '') + Number(v).toFixed(2);
      ticks = [fmt(-stats.absMaxM3), '0', fmt(stats.absMaxM3)];
    } else if (primaryLayer === 'v2') {
      title = 'Shear V2';
      unit = 't';
      gradient = 'linear-gradient(90deg, #2563eb 0%, #f8fafc 50%, #dc2626 100%)';
      minVal = stats.minV2; maxVal = stats.maxV2;
      minId = stats.minV2Id; maxId = stats.maxV2Id;
      fmt = (v) => (v > 0 ? '+' : '') + Number(v).toFixed(2);
      ticks = [fmt(-stats.absMaxV2), '0', fmt(stats.absMaxV2)];
    } else if (primaryLayer === 'fy') {
      title = 'Steel Grade Fy';
      unit = 'ksc';
      gradient = 'linear-gradient(90deg, #0284c7 0%, #0d9488 55%, #7c3aed 100%)';
      minVal = stats.minFy; maxVal = stats.maxFy;
      minId = stats.minFyId; maxId = stats.maxFyId;
      fmt = (v) => String(Math.round(v));
      ticks = ['SR24', 'SD40', 'SD50'];
    }

    el.innerHTML =
      `<div class="flex items-center justify-between gap-2 mb-1">` +
        `<span class="font-black text-[10px] tracking-wide">${_esc(title)} <span class="font-normal opacity-75">(${_esc(unit)})</span></span>` +
        `<span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 border border-slate-700">${_esc(modeLabel)}</span>` +
      `</div>` +
      `<div class="h-2 w-full rounded-sm border border-slate-500/50" style="background:${gradient};"></div>` +
      `<div class="flex items-center justify-between text-[8.5px] font-mono opacity-75 mt-0.5">` +
        `<span>${_esc(ticks[0])}</span><span>${_esc(ticks[1])}</span><span>${_esc(ticks[2])}</span>` +
      `</div>` +
      `<div class="mt-1 pt-1 border-t border-slate-700/70 grid grid-cols-2 gap-1.5 text-[9.5px] font-mono">` +
        `<div><span class="opacity-70">Min:</span> <b>${_esc(fmt(minVal))}</b> <span class="text-sky-300">${_esc(minId)}</span></div>` +
        `<div class="text-right"><span class="opacity-70">Max:</span> <b>${_esc(fmt(maxVal))}</b> <span class="text-rose-300">${_esc(maxId)}</span></div>` +
      `</div>`;
    el.classList.remove('hidden');
  }

  function bimRefresh3DAnalysisOverlay() {
    // Sync layer toggle button styles
    ['dc', 'm3', 'v2', 'fy'].forEach(k => {
      const btn = document.getElementById(`bim-3d-ov-${k}`);
      if (!btn) return;
      const on = !!bim3DLayerState[k];
      btn.className = on
        ? 'px-2 py-0.5 rounded bg-emerald-600 text-white font-black text-[10px] shadow transition'
        : 'px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 font-bold text-[10px] transition';
    });

    // Sync display mode segmented toggle styles
    const btnSolid = document.getElementById('bim-3d-mode-solid');
    const btnDiag = document.getElementById('bim-3d-mode-diagram');
    const isDiag = bim3DLayerState.displayMode === 'diagram';
    if (btnSolid) {
      btnSolid.className = !isDiag
        ? 'px-1.5 py-0.5 rounded bg-sky-600 text-white font-black text-[9.5px] transition'
        : 'px-1.5 py-0.5 rounded text-slate-300 hover:text-white font-semibold text-[9.5px] transition';
    }
    if (btnDiag) {
      btnDiag.className = isDiag
        ? 'px-1.5 py-0.5 rounded bg-sky-600 text-white font-black text-[9.5px] transition'
        : 'px-1.5 py-0.5 rounded text-slate-300 hover:text-white font-semibold text-[9.5px] transition';
    }

    const activeKeys = ['dc', 'm3', 'v2', 'fy'].filter(k => bim3DLayerState[k]);
    const primaryLayer = _getPrimaryActiveLayer(activeKeys);

    if (typeof THREE === 'undefined' || !window.r3dState || !window.r3dState.mainScene) {
      bimRefresh3DLegend(null, null);
      return;
    }

    const scene = window.r3dState.mainScene;
    const old = scene.getObjectByName('bim_analysis_overlay');
    if (old) _disposeOverlayGroup(old);

    if (activeKeys.length === 0) {
      bimRefresh3DLegend(null, null);
      if (window.r3dState.mainRenderer && window.r3dState.mainCamera) {
        window.r3dState.mainRenderer.render(scene, window.r3dState.mainCamera);
      }
      return;
    }

    const gx = _gridPos(typeof gridX !== 'undefined' ? gridX : []);
    const gy = _gridPos(typeof gridY !== 'undefined' ? gridY : []);
    const getZ = (fl) => (typeof LEVEL_Z !== 'undefined' && LEVEL_Z[fl] != null) ? Number(LEVEL_Z[fl]) : (fl === 0 ? -1.2 : (fl - 1) * 3.2);
    const takedown = (typeof calculateLoadTakedown === 'function') ? calculateLoadTakedown() : null;
    const bList = (typeof beams !== 'undefined' && Array.isArray(beams)) ? beams : [];
    const scopeFl = (window.r3dState.scope === 'floor' && typeof currentFloor !== 'undefined') ? Number(currentFloor) : 'all';

    // Pass 1: gather beam metrics & live min/max stats
    const items = [];
    const stats = {
      minDC: Infinity, maxDC: -Infinity, minDCId: '-', maxDCId: '-',
      minM3: Infinity, maxM3: -Infinity, minM3Id: '-', maxM3Id: '-', absMaxM3: 0.01,
      minV2: Infinity, maxV2: -Infinity, minV2Id: '-', maxV2Id: '-', absMaxV2: 0.01,
      minFy: Infinity, maxFy: -Infinity, minFyId: '-', maxFyId: '-'
    };

    for (let i = 0; i < bList.length; i++) {
      const b = bList[i];
      if (!b || !b.start || !b.end) continue;
      if (scopeFl !== 'all' && Number(b.floor) !== scopeFl) continue;
      const x1 = gx[b.start.i], z1 = gy[b.start.j];
      const x2 = gx[b.end.i], z2 = gy[b.end.j];
      if (x1 == null || z1 == null || x2 == null || z2 == null) continue;
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.01) continue;

      const bInfo = (takedown && takedown.beamDCMap && typeof takedown.beamDCMap.get === 'function')
        ? takedown.beamDCMap.get(b)
        : (takedown && takedown.beamDetails ? takedown.beamDetails[i] : null);
      const dc = bInfo && Number.isFinite(bInfo.dc) ? bInfo.dc : 0.45;
      const m3Pos = bInfo && Number.isFinite(bInfo.muPosTonM) ? bInfo.muPosTonM
        : (bInfo && Number.isFinite(bInfo.muMaxTonM) ? bInfo.muMaxTonM : 1.2);
      const m3Neg = bInfo && Number.isFinite(bInfo.muNegTonM) ? -Math.abs(bInfo.muNegTonM) : -m3Pos * 0.72;
      const v2Mag = bInfo && Number.isFinite(bInfo.vuMaxTon) ? Math.abs(bInfo.vuMaxTon) : 1.8;
      const fy = (String(b.topBar || 'DB16').includes('RB')) ? 2400 : 4000;
      const id = _beamDisplayId(b, i);

      if (dc < stats.minDC) { stats.minDC = dc; stats.minDCId = id; }
      if (dc > stats.maxDC) { stats.maxDC = dc; stats.maxDCId = id; }
      if (m3Neg < stats.minM3) { stats.minM3 = m3Neg; stats.minM3Id = id; }
      if (m3Pos > stats.maxM3) { stats.maxM3 = m3Pos; stats.maxM3Id = id; }
      if (-v2Mag < stats.minV2) { stats.minV2 = -v2Mag; stats.minV2Id = id; }
      if (v2Mag > stats.maxV2) { stats.maxV2 = v2Mag; stats.maxV2Id = id; }
      if (fy < stats.minFy) { stats.minFy = fy; stats.minFyId = id; }
      if (fy > stats.maxFy) { stats.maxFy = fy; stats.maxFyId = id; }

      items.push({ b, i, id, x1, z1, x2, z2, y: getZ(b.floor), len, dc, m3Pos, m3Neg, v2Mag, fy });
    }

    if (items.length === 0) {
      bimRefresh3DLegend(null, null);
      return;
    }

    stats.absMaxM3 = Math.max(0.01, Math.abs(stats.minM3), Math.abs(stats.maxM3));
    stats.absMaxV2 = Math.max(0.01, Math.abs(stats.minV2), Math.abs(stats.maxV2));

    // Pass 2: build 3D group (solid envelopes or diagram ribbons + capped sprites)
    const grp = new THREE.Group();
    grp.name = 'bim_analysis_overlay';

    const spriteCap = 36;
    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      let bw = 0.24, bd = 0.44;
      if (it.b.size && String(it.b.size).includes('x')) {
        const sp = String(it.b.size).split('x').map(Number);
        if (Number.isFinite(sp[0]) && sp[0] > 0) bw = sp[0] + 0.04;
        if (Number.isFinite(sp[1]) && sp[1] > 0) bd = sp[1] + 0.04;
      } else {
        bw = Math.max(0.18, (Number(it.b.w) || 20) / 100) + 0.04;
        bd = Math.max(0.32, (Number(it.b.h) || 40) / 100) + 0.04;
      }
      const cx = (it.x1 + it.x2) * 0.5;
      const cz = (it.z1 + it.z2) * 0.5;
      const ang = Math.atan2(it.z2 - it.z1, it.x2 - it.x1);

      if (bim3DLayerState.displayMode === 'diagram') {
        const yBase = it.y + 0.02;
        if (primaryLayer === 'm3') {
          const samples = [];
          for (let s = 0; s <= 12; s++) {
            const t = s / 12;
            // Smooth parabolic bending moment from m3Neg (ends) to m3Pos (mid-span)
            const shape = 4 * t * (1 - t);
            samples.push(it.m3Neg + (it.m3Pos - it.m3Neg) * shape);
          }
          const rib = _makeFilledDiagramRibbon(THREE, it.x1, yBase, it.z1, it.x2, it.z2, samples, stats.absMaxM3, 0.95, v => _evalDivergingColorInt(v, stats.absMaxM3));
          if (rib) grp.add(rib);
        } else if (primaryLayer === 'v2') {
          const samples = [];
          for (let s = 0; s <= 8; s++) {
            const t = s / 8;
            samples.push(it.v2Mag * (1 - 2 * t));
          }
          const rib = _makeFilledDiagramRibbon(THREE, it.x1, yBase, it.z1, it.x2, it.z2, samples, stats.absMaxV2, 0.9, v => _evalDivergingColorInt(v, stats.absMaxV2));
          if (rib) grp.add(rib);
        } else {
          const val = primaryLayer === 'fy' ? it.fy : it.dc;
          const colHex = primaryLayer === 'fy' ? _evalFyColorInt(val) : _evalDCColorInt(val);
          const hVal = primaryLayer === 'fy' ? 0.55 : Math.max(0.2, Math.min(0.9, (it.dc / Math.max(1.0, stats.maxDC)) * 0.85));
          const samples = [hVal, hVal, hVal, hVal];
          const rib = _makeFilledDiagramRibbon(THREE, it.x1, yBase, it.z1, it.x2, it.z2, samples, 1.0, 1.0, () => colHex);
          if (rib) grp.add(rib);
        }
      } else {
        // Solid Member Color envelope
        let colInt = _evalDCColorInt(it.dc);
        if (primaryLayer === 'm3') colInt = _evalDivergingColorInt(it.m3Pos, stats.absMaxM3);
        else if (primaryLayer === 'v2') colInt = _evalDivergingColorInt(it.v2Mag, stats.absMaxV2);
        else if (primaryLayer === 'fy') colInt = _evalFyColorInt(it.fy);

        const boxGeo = new THREE.BoxGeometry(it.len, bd, bw);
        const boxMat = new THREE.MeshBasicMaterial({
          color: colInt,
          transparent: true,
          opacity: 0.72,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(boxGeo, boxMat);
        mesh.position.set(cx, it.y - (bd * 0.5 - 0.02), cz);
        mesh.rotation.y = -ang;
        mesh.renderOrder = 20;
        grp.add(mesh);
      }

      if (k < spriteCap) {
        const parts = [];
        if (bim3DLayerState.dc) parts.push(`D/C ${it.dc.toFixed(2)}`);
        if (bim3DLayerState.m3) parts.push(`M3 ${it.m3Pos.toFixed(1)}`);
        if (bim3DLayerState.v2) parts.push(`V2 ${it.v2Mag.toFixed(1)}`);
        if (bim3DLayerState.fy) parts.push(`Fy ${it.fy}`);

        const txt = parts.join(' | ');
        const bg = (bim3DLayerState.dc && it.dc > 1.0) ? 'rgba(190,18,60,0.92)'
          : (bim3DLayerState.dc && it.dc > 0.85) ? 'rgba(217,119,6,0.92)'
          : 'rgba(15,23,42,0.88)';
        const border = (bim3DLayerState.dc && it.dc > 1.0) ? '#fda4af'
          : (bim3DLayerState.dc && it.dc > 0.85) ? '#fcd34d'
          : '#38bdf8';

        const sp = _makeSpriteBadge(THREE, txt, bg, border);
        sp.position.set(cx, it.y + (bim3DLayerState.displayMode === 'diagram' ? 0.98 : 0.28), cz);
        grp.add(sp);
      }
    }

    scene.add(grp);
    bimRefresh3DLegend(stats, primaryLayer);
    if (window.r3dState.mainRenderer && window.r3dState.mainCamera) {
      window.r3dState.mainRenderer.render(scene, window.r3dState.mainCamera);
    }
  }

  function bimToggle3DLayer(key) {
    if (!['dc', 'm3', 'v2', 'fy'].includes(key)) return;
    bim3DLayerState[key] = !bim3DLayerState[key];
    if (bim3DLayerState[key]) bim3DLayerState.primaryLayer = key;
    bimRefresh3DAnalysisOverlay();
  }

  function bimSet3DDisplayMode(mode) {
    bim3DLayerState.displayMode = (mode === 'diagram') ? 'diagram' : 'solid';
    bimRefresh3DAnalysisOverlay();
  }

  // ===========================================================================
  // 3) BEAM INSPECTOR + SECTION CARD (Synced x-axis FBD / V2 / M3 / δ + Probe)
  // ===========================================================================
  const bimInspectorState = {
    open: false,
    beamIdx: 0,
    probeFrac: 0.5, // 0..1 along beam span
    model: null
  };

  function computeBeamInspectorModel(beamIdx) {
    const bList = (typeof beams !== 'undefined' && Array.isArray(beams)) ? beams : [];
    if (bList.length === 0) return null;
    const idx = Math.max(0, Math.min(bList.length - 1, Number(beamIdx) || 0));
    const b = bList[idx];
    const gx = _gridPos(typeof gridX !== 'undefined' ? gridX : []);
    const gy = _gridPos(typeof gridY !== 'undefined' ? gridY : []);
    const x1 = gx[b.start.i] ?? 0, z1 = gy[b.start.j] ?? 0;
    const x2 = gx[b.end.i] ?? 4, z2 = gy[b.end.j] ?? 0;
    const L = Math.max(0.5, Math.hypot(x2 - x1, z2 - z1) || Number(b.length) || 4.0);
    const [bwRaw, bhRaw] = String(b.size || '0.20x0.40').split('x').map(Number);
    const bw = bwRaw || 0.20, bh = bhRaw || 0.40;

    const takedown = (typeof calculateLoadTakedown === 'function') ? calculateLoadTakedown() : null;
    const bInfo = takedown && takedown.beamDetails ? takedown.beamDetails[idx] : null;
    const bDet = (typeof computeBeamRebarDetail === 'function') ? computeBeamRebarDetail(b) : null;
    const checks = (typeof analyzeBeamTextbookChecks === 'function') ? analyzeBeamTextbookChecks(b, bInfo) : null;

    // Extract factored uniform load wu (t/m) and service load ws (t/m)
    const vuMax = (bInfo && Number.isFinite(bInfo.vuMaxTon) && bInfo.vuMaxTon > 0) ? bInfo.vuMaxTon : (1.5 * L * 0.5);
    const wu = (bInfo && Number.isFinite(bInfo.wuTonM) && bInfo.wuTonM > 0) ? bInfo.wuTonM : ((2 * vuMax) / L);
    const ws = wu / 1.52; // approximate service-to-factored ratio
    const dc = (bInfo && Number.isFinite(bInfo.dc)) ? bInfo.dc : 0.50;
    const fcKsc = (typeof getActiveFcKsc === 'function') ? getActiveFcKsc() : 240;
    const fyKsc = (String(b.topBar || 'DB16').includes('RB')) ? 2400 : 4000;

    // Detect simple vs partially continuous end restraint (ACI/EIT typical end moment factor)
    const isX = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
    const hasContAt = (ci, cj, signDir) => bList.some((ob, oi) => {
      if (oi === idx || Number(ob.floor) !== Number(b.floor) || !ob.start || !ob.end) return false;
      const ox1 = gx[ob.start.i], oz1 = gy[ob.start.j], ox2 = gx[ob.end.i], oz2 = gy[ob.end.j];
      const oIsX = Math.abs(ox2 - ox1) >= Math.abs(oz2 - oz1);
      if (oIsX !== isX) return false;
      const matchStart = (ob.start.i === ci && ob.start.j === cj);
      const matchEnd = (ob.end.i === ci && ob.end.j === cj);
      if (!matchStart && !matchEnd) return false;
      const other = matchStart ? ob.end : ob.start;
      const delta = isX ? (other.i - ci) : (other.j - cj);
      return delta * signDir > 0;
    });
    const dirSign = isX ? Math.sign(x2 - x1 || 1) : Math.sign(z2 - z1 || 1);
    const contL = hasContAt(b.start.i, b.start.j, -dirSign);
    const contR = hasContAt(b.end.i, b.end.j, dirSign);

    // End negative moments (t-m) using standard continuous beam coefficients (wL^2/11 continuous, wL^2/24 exterior)
    const mL = -(wu * L * L) / (contL ? 11.0 : 24.0);
    const mR = -(wu * L * L) / (contR ? 11.0 : 24.0);
    const rL = (wu * L * 0.5) + (mR - mL) / L;
    const rR = wu * L - rL;

    // Elastic bending stiffness EI (t-m^2): Ec = 15100*sqrt(fc') ksc -> * 10 t/m^2, Ie ~ 0.50 * Ig (cracked)
    const ecTm2 = 15100 * Math.sqrt(fcKsc) * 10;
    const igM4 = (bw * Math.pow(bh, 3)) / 12;
    const eiTm2 = Math.max(100, ecTm2 * igM4 * 0.50);
    const fixFactor = (contL && contR) ? 0.35 : ((contL || contR) ? 0.55 : 1.0);

    // Sample 41 stations along x = 0..L
    const N = 40;
    const samples = [];
    let maxAbsV = 0.01, maxPosM = 0.01, minNegM = -0.01, maxDeflMm = 0.01;
    for (let k = 0; k <= N; k++) {
      const f = k / N;
      const x = f * L;
      const V = rL - wu * x;
      const M = mL + rL * x - 0.5 * wu * x * x;
      // Elastic deflection shape (mm) scaled by continuity factor
      const deflM = fixFactor * (ws * x * (Math.pow(L, 3) - 2 * L * x * x + Math.pow(x, 3))) / (24 * eiTm2);
      const deflMm = Math.max(0, deflM * 1000);
      if (Math.abs(V) > maxAbsV) maxAbsV = Math.abs(V);
      if (M > maxPosM) maxPosM = M;
      if (M < minNegM) minNegM = M;
      if (deflMm > maxDeflMm) maxDeflMm = deflMm;
      samples.push({ f, x, V, M, deflMm });
    }

    const evalAt = (frac) => {
      const f = Math.max(0, Math.min(1, Number(frac) || 0));
      const x = f * L;
      const V = rL - wu * x;
      const M = mL + rL * x - 0.5 * wu * x * x;
      const deflMm = Math.max(0, fixFactor * (ws * x * (Math.pow(L, 3) - 2 * L * x * x + Math.pow(x, 3))) / (24 * eiTm2) * 1000);
      return { f, x, V, M, deflMm };
    };

    return {
      idx, b, tag: b.tag || `B${idx + 1}`, floor: Number(b.floor) || 1,
      floorLabel: _floorLabel(Number(b.floor) || 1),
      L, bw, bh, wu, ws, rL, rR, mL, mR, contL, contR,
      dc, fcKsc, fyKsc,
      maxAbsV, maxPosM, minNegM, maxDeflMm,
      deflRatio: maxDeflMm > 0.01 ? Math.round((L * 1000) / maxDeflMm) : 9999,
      bDet, checks,
      samples,
      evalAt
    };
  }

  function _renderSyncedChartsSVG(m, probeFrac) {
    const W = 580, padL = 58, padR = 24, plotW = W - padL - padR;
    const xOf = (f) => padL + f * plotW;
    const probeX = xOf(probeFrac);
    const pr = m.evalAt(probeFrac);

    // Edge-safe anchor & X clamp for floating probe callout so text never clips at column faces (f=0 or f=1)
    const probeAnchor = probeFrac < 0.16 ? 'start' : (probeFrac > 0.84 ? 'end' : 'middle');
    const probeTxtX = probeFrac < 0.16 ? Math.max(padL + 3, probeX + 4) : (probeFrac > 0.84 ? Math.min(padL + plotW - 3, probeX - 4) : probeX);

    const chart = (title, unit, h, bodyFn) => {
      return `<div class="bg-slate-950/70 border border-slate-700/80 rounded-lg p-1.5">` +
        `<div class="flex items-center justify-between gap-2 text-[10px] px-1 mb-0.5 flex-wrap"><span class="font-bold text-slate-200">${title}</span><span class="font-mono text-slate-400">${unit}</span></div>` +
        `<svg viewBox="0 0 ${W} ${h}" onclick="bimScrubChart(event, this)" class="bim-sync-svg w-full h-auto block cursor-crosshair select-none" data-padl="${padL}" data-plotw="${plotW}">` +
        bodyFn(h) +
        `<line x1="${probeX.toFixed(1)}" y1="6" x2="${probeX.toFixed(1)}" y2="${h - 14}" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="3,2" />` +
        `</svg></div>`;
    };

    // 1) FBD
    const fbdHtml = chart('1. Free-Body Diagram (FBD)', `wu = ${m.wu.toFixed(2)} t/m · L = ${m.L.toFixed(2)} ม.`, 82, (H) => {
      const yBeam = 46;
      let arrows = '';
      for (let i = 0; i <= 10; i++) {
        const ax = xOf(i / 10);
        arrows += `<line x1="${ax.toFixed(1)}" y1="14" x2="${ax.toFixed(1)}" y2="${yBeam - 6}" stroke="#38bdf8" stroke-width="1.2"/>` +
          `<polygon points="${ax.toFixed(1)},${yBeam - 4} ${(ax - 2.5).toFixed(1)},${yBeam - 10} ${(ax + 2.5).toFixed(1)},${yBeam - 10}" fill="#38bdf8"/>`;
      }
      return `<line x1="${padL}" y1="14" x2="${padL + plotW}" y2="14" stroke="#38bdf8" stroke-width="1.5"/>` +
        arrows +
        `<rect x="${padL}" y="${yBeam - 4}" width="${plotW}" height="8" rx="2" fill="#475569" stroke="#cbd5e1" stroke-width="1"/>` +
        `<polygon points="${padL},${yBeam + 4} ${padL - 7},${yBeam + 16} ${padL + 7},${yBeam + 16}" fill="#22c55e"/>` +
        `<polygon points="${padL + plotW},${yBeam + 4} ${padL + plotW - 7},${yBeam + 16} ${padL + plotW + 7},${yBeam + 16}" fill="#22c55e"/>` +
        `<text x="${padL - 6}" y="${yBeam + 3}" fill="#94a3b8" font-size="8.5" font-family="monospace" text-anchor="end">t/m</text>` +
        `<text x="${padL + 10}" y="${H - 4}" fill="#86efac" font-size="9" font-family="monospace">RL=${m.rL.toFixed(2)}t</text>` +
        `<text x="${padL + plotW - 10}" y="${H - 4}" fill="#86efac" font-size="9" font-family="monospace" text-anchor="end">RR=${m.rR.toFixed(2)}t</text>` +
        `<text x="${probeTxtX.toFixed(1)}" y="10" fill="#fde68a" font-size="8.5" font-family="monospace" text-anchor="${probeAnchor}">x=${pr.x.toFixed(2)}m</text>`;
    });

    // 2) Shear V2 (+ upward, - downward)
    const vHtml = chart('2. แรงเฉือน Shear (V₂)', `Vmax = ±${m.maxAbsV.toFixed(2)} t · (+ขึ้น / -ลง)`, 92, (H) => {
      const y0 = H * 0.48;
      const scY = (H * 0.30) / Math.max(0.01, m.maxAbsV);
      const pts = m.samples.map(s => `${xOf(s.f).toFixed(1)},${(y0 - s.V * scY).toFixed(1)}`).join(' ');
      const poly = `${padL},${y0} ${pts} ${padL + plotW},${y0}`;
      const py = y0 - pr.V * scY;
      const callY = py < y0 ? Math.min(H - 16, py + 14) : Math.max(14, py - 8);
      return `<line x1="${padL}" y1="10" x2="${padL}" y2="${H - 14}" stroke="#475569" stroke-width="0.8"/>` +
        `<line x1="${padL}" y1="${y0}" x2="${padL + plotW}" y2="${y0}" stroke="#64748b" stroke-width="1"/>` +
        `<polygon points="${poly}" fill="rgba(14,165,233,0.22)" />` +
        `<polyline points="${pts}" fill="none" stroke="#38bdf8" stroke-width="2"/>` +
        `<circle cx="${probeX.toFixed(1)}" cy="${py.toFixed(1)}" r="3.5" fill="#f59e0b" stroke="#fff" stroke-width="1"/>` +
        `<text x="${probeTxtX.toFixed(1)}" y="${callY.toFixed(1)}" fill="#bae6fd" font-size="8.5" font-family="monospace" font-weight="bold" text-anchor="${probeAnchor}">${pr.V >= 0 ? '+' : ''}${pr.V.toFixed(2)}t</text>` +
        `<text x="${padL - 5}" y="16" fill="#94a3b8" font-size="8.5" font-family="monospace" text-anchor="end">+${m.maxAbsV.toFixed(1)}t</text>` +
        `<text x="${padL - 5}" y="${(y0 + 3).toFixed(1)}" fill="#64748b" font-size="8" font-family="monospace" text-anchor="end">0</text>` +
        `<text x="${padL - 5}" y="${H - 14}" fill="#94a3b8" font-size="8.5" font-family="monospace" text-anchor="end">-${m.maxAbsV.toFixed(1)}t</text>`;
    });

    // 3) Moment M3 (Structural convention: -M tension top drawn upward, +M tension bottom drawn downward)
    const mHtml = chart('3. โมเมนต์ดัด Moment (M₃)', `+M=${m.maxPosM.toFixed(2)} / -M=${Math.abs(m.minNegM).toFixed(2)} t-m · (-M บน / +M ล่าง)`, 96, (H) => {
      const maxM = Math.max(Math.abs(m.maxPosM), Math.abs(m.minNegM), 0.01);
      const y0 = H * 0.44;
      const scY = (H * 0.32) / maxM;
      const pts = m.samples.map(s => `${xOf(s.f).toFixed(1)},${(y0 + s.M * scY).toFixed(1)}`).join(' ');
      const poly = `${padL},${y0} ${pts} ${padL + plotW},${y0}`;
      const py = y0 + pr.M * scY;
      const callY = py > y0 ? Math.max(14, py - 8) : Math.min(H - 16, py + 14);
      return `<line x1="${padL}" y1="10" x2="${padL}" y2="${H - 14}" stroke="#475569" stroke-width="0.8"/>` +
        `<line x1="${padL}" y1="${y0}" x2="${padL + plotW}" y2="${y0}" stroke="#64748b" stroke-width="1"/>` +
        `<polygon points="${poly}" fill="rgba(244,63,94,0.22)" />` +
        `<polyline points="${pts}" fill="none" stroke="#fb7185" stroke-width="2"/>` +
        `<circle cx="${probeX.toFixed(1)}" cy="${py.toFixed(1)}" r="3.5" fill="#f59e0b" stroke="#fff" stroke-width="1"/>` +
        `<text x="${probeTxtX.toFixed(1)}" y="${callY.toFixed(1)}" fill="#fecdd3" font-size="8.5" font-family="monospace" font-weight="bold" text-anchor="${probeAnchor}">${pr.M >= 0 ? '+' : ''}${pr.M.toFixed(2)}</text>` +
        `<text x="${padL - 5}" y="16" fill="#fda4af" font-size="8.5" font-family="monospace" text-anchor="end">-${Math.abs(m.minNegM).toFixed(1)}</text>` +
        `<text x="${padL - 5}" y="${(y0 + 3).toFixed(1)}" fill="#64748b" font-size="8" font-family="monospace" text-anchor="end">0</text>` +
        `<text x="${padL - 5}" y="${H - 14}" fill="#fda4af" font-size="8.5" font-family="monospace" text-anchor="end">+${m.maxPosM.toFixed(1)}</text>`;
    });

    // 4) Deflection δ (downward positive)
    const dHtml = chart('4. การแอ่นตัว Deflection (δ)', `δmax = ${m.maxDeflMm.toFixed(2)} mm (L/${m.deflRatio}) · แอ่นลง (+)`, 88, (H) => {
      const y0 = 16;
      const scY = (H - 38) / Math.max(0.01, m.maxDeflMm);
      const pts = m.samples.map(s => `${xOf(s.f).toFixed(1)},${(y0 + s.deflMm * scY).toFixed(1)}`).join(' ');
      const poly = `${padL},${y0} ${pts} ${padL + plotW},${y0}`;
      const py = y0 + pr.deflMm * scY;
      const callY = Math.max(12, py - 7);
      return `<line x1="${padL}" y1="${y0}" x2="${padL}" y2="${H - 16}" stroke="#475569" stroke-width="0.8"/>` +
        `<line x1="${padL}" y1="${y0}" x2="${padL + plotW}" y2="${y0}" stroke="#64748b" stroke-width="1"/>` +
        `<polygon points="${poly}" fill="rgba(16,185,129,0.20)" />` +
        `<polyline points="${pts}" fill="none" stroke="#34d399" stroke-width="2"/>` +
        `<circle cx="${probeX.toFixed(1)}" cy="${py.toFixed(1)}" r="3.5" fill="#f59e0b" stroke="#fff" stroke-width="1"/>` +
        `<text x="${probeTxtX.toFixed(1)}" y="${callY.toFixed(1)}" fill="#a7f3d0" font-size="8.5" font-family="monospace" font-weight="bold" text-anchor="${probeAnchor}">${pr.deflMm.toFixed(2)}mm</text>` +
        `<text x="${padL - 5}" y="${y0 + 3}" fill="#64748b" font-size="8" font-family="monospace" text-anchor="end">0</text>` +
        `<text x="${padL - 5}" y="${H - 18}" fill="#6ee7b7" font-size="8.5" font-family="monospace" text-anchor="end">${m.maxDeflMm.toFixed(2)}</text>` +
        `<text x="${padL}" y="${H - 3}" fill="#94a3b8" font-size="8.5" font-family="monospace">x=0.00m</text>` +
        `<text x="${padL + plotW * 0.5}" y="${H - 3}" fill="#94a3b8" font-size="8.5" font-family="monospace" text-anchor="middle">${(m.L * 0.5).toFixed(2)}m</text>` +
        `<text x="${padL + plotW}" y="${H - 3}" fill="#94a3b8" font-size="8.5" font-family="monospace" text-anchor="end">${m.L.toFixed(2)}m</text>`;
    });

    return fbdHtml + vHtml + mHtml + dHtml;
  }

  function _renderSectionCardSVG(m) {
    const W = 180, H = 200;
    const bwCm = Math.round(m.bw * 100);
    const bhCm = Math.round(m.bh * 100);
    const sc = Math.min(110 / Math.max(15, bwCm), 135 / Math.max(25, bhCm));
    const rw = bwCm * sc, rh = bhCm * sc;
    const x0 = (W - rw) * 0.5, y0 = (H - rh) * 0.5;
    const covPx = Math.max(6, 3 * sc);

    const parseN = (spec, defN) => {
      const mt = String(spec || '').match(/(\d+)\s*[-x]/i);
      return mt ? Math.max(1, parseInt(mt[1], 10)) : defN;
    };
    const nTop = parseN(m.b.topBar, 2);
    const nBot = parseN(m.b.botBar, 3);
    const hasEx = m.b.extraBar && m.b.extraBar !== 'none' && String(m.b.extraBar).trim() !== '';
    const nEx = hasEx ? parseN(m.b.extraBar, 2) : 0;

    const drawDots = (n, yDot, color, r = 4) => {
      let out = '';
      const xL = x0 + covPx + 4, xR = x0 + rw - covPx - 4;
      for (let i = 0; i < n; i++) {
        const cx = n === 1 ? (xL + xR) * 0.5 : (xL + ((xR - xL) * i) / (n - 1));
        out += `<circle cx="${cx.toFixed(1)}" cy="${yDot.toFixed(1)}" r="${r}" fill="${color}" stroke="#0f172a" stroke-width="1"/>`;
      }
      return out;
    };

    return `<svg viewBox="0 0 ${W} ${H}" class="w-full max-w-[180px] mx-auto block">` +
      `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" rx="2" fill="#e2e8f0" stroke="#334155" stroke-width="2"/>` +
      `<rect x="${(x0 + covPx).toFixed(1)}" y="${(y0 + covPx).toFixed(1)}" width="${(rw - 2 * covPx).toFixed(1)}" height="${(rh - 2 * covPx).toFixed(1)}" rx="5" fill="none" stroke="#64748b" stroke-width="2"/>` +
      drawDots(nTop, y0 + covPx + 5, '#dc2626', 4.2) +
      (nEx > 0 ? drawDots(nEx, y0 + covPx + 17, '#f97316', 3.6) : '') +
      drawDots(nBot, y0 + rh - covPx - 5, '#2563eb', 4.2) +
      `<text x="${W * 0.5}" y="${y0 - 8}" fill="#cbd5e1" font-size="11" font-family="monospace" text-anchor="middle">b = ${bwCm} ซม.</text>` +
      `<text x="${x0 + rw + 8}" y="${H * 0.5 + 4}" fill="#cbd5e1" font-size="11" font-family="monospace">h=${bhCm}</text>` +
      `</svg>`;
  }

  function _renderBeamInspectorBody() {
    const modal = document.getElementById('bim-beam-inspector');
    if (!modal || !bimInspectorState.open) return;

    const bList = (typeof beams !== 'undefined' && Array.isArray(beams)) ? beams : [];
    const sel = document.getElementById('bim-bi-select');
    if (sel) {
      sel.innerHTML = bList.map((b, i) => {
        const lbl = `${_floorLabel(b.floor)} · ${b.tag || 'B' + (i + 1)} (${b.size || '0.20x0.40'})`;
        return `<option value="${i}" ${i === bimInspectorState.beamIdx ? 'selected' : ''}>${_esc(lbl)}</option>`;
      }).join('');
    }

    const m = computeBeamInspectorModel(bimInspectorState.beamIdx);
    bimInspectorState.model = m;
    const chartsEl = document.getElementById('bim-bi-charts');
    const cardEl = document.getElementById('bim-bi-section-card');
    const readoutEl = document.getElementById('bim-bi-probe-readout');
    const sliderEl = document.getElementById('bim-bi-probe-slider');

    if (!m) {
      if (chartsEl) chartsEl.innerHTML = '<div class="text-slate-400 text-xs py-6 text-center">ยังไม่มีคานในโมเดล — กรุณาวางคานหรือกด "ตัวอย่างตำรา" ก่อน</div>';
      if (cardEl) cardEl.innerHTML = '';
      return;
    }

    if (sliderEl && document.activeElement !== sliderEl) {
      sliderEl.value = bimInspectorState.probeFrac.toFixed(2);
    }

    const pr = m.evalAt(bimInspectorState.probeFrac);
    if (readoutEl) {
      readoutEl.innerHTML =
        `<span class="text-amber-300 font-bold">x = ${pr.x.toFixed(2)} ม.</span>` +
        `<span class="text-slate-500">|</span>` +
        `<span class="text-sky-300">V2 = ${pr.V.toFixed(2)} t</span>` +
        `<span class="text-slate-500">|</span>` +
        `<span class="text-rose-300">M3 = ${pr.M >= 0 ? '+' : ''}${pr.M.toFixed(2)} t-m</span>` +
        `<span class="text-slate-500">|</span>` +
        `<span class="text-emerald-300">δ = ${pr.deflMm.toFixed(2)} mm</span>`;
    }

    if (chartsEl) {
      chartsEl.innerHTML = _renderSyncedChartsSVG(m, bimInspectorState.probeFrac);
      chartsEl.querySelectorAll('.bim-sync-svg').forEach(svg => {
        const updateFromPointer = (ev) => {
          const rect = svg.getBoundingClientRect();
          if (!rect.width) return;
          const padL = Number(svg.getAttribute('data-padl')) || 48;
          const plotW = Number(svg.getAttribute('data-plotw')) || 492;
          const vx = ((ev.clientX - rect.left) / rect.width) * 560;
          const frac = Math.max(0, Math.min(1, (vx - padL) / plotW));
          bimUpdateProbe(frac);
        };
        svg.addEventListener('pointermove', (ev) => {
          if (ev.pointerType === 'mouse' || ev.buttons > 0) updateFromPointer(ev);
        });
        svg.addEventListener('pointerdown', updateFromPointer);
      });
    }

    if (cardEl) {
      const dcCls = m.dc > 1.0 ? 'bg-rose-600 text-white' : (m.dc > 0.85 ? 'bg-amber-500 text-slate-950' : 'bg-emerald-600 text-white');
      const dcTxt = m.dc > 1.0 ? `OVER (${m.dc.toFixed(2)})` : `OK (${m.dc.toFixed(2)})`;
      cardEl.innerHTML =
        `<div class="flex items-center justify-between gap-2 border-b border-slate-700 pb-1.5 mb-2">` +
        `<span class="font-bold text-amber-300 text-xs">หน้าตัด ${_esc(m.tag)} (${_esc(m.floorLabel)})</span>` +
        `<span class="px-2 py-0.5 rounded font-mono font-bold text-[10px] ${dcCls}">D/C ${dcTxt}</span>` +
        `</div>` +
        _renderSectionCardSVG(m) +
        `<div class="mt-2 space-y-1 text-[11px] font-mono bg-slate-950/70 border border-slate-700/80 rounded-lg p-2">` +
        `<div class="flex justify-between"><span class="text-slate-400">ช่วงคาน (L):</span><span class="text-slate-100 font-bold">${m.L.toFixed(2)} ม.</span></div>` +
        `<div class="flex justify-between"><span class="text-slate-400">หน้าตัด (b×h):</span><span class="text-slate-100 font-bold">${Math.round(m.bw * 100)}×${Math.round(m.bh * 100)} ซม.</span></div>` +
        `<div class="flex justify-between"><span class="text-slate-400">เหล็กบน:</span><span class="text-rose-300 font-bold">${_esc(m.b.topBar || '2-DB16')}</span></div>` +
        `<div class="flex justify-between"><span class="text-slate-400">เสริมพิเศษบน:</span><span class="text-orange-300 font-bold">${_esc(m.b.extraBar && m.b.extraBar !== 'none' ? m.b.extraBar : '—')}</span></div>` +
        `<div class="flex justify-between"><span class="text-slate-400">เหล็กล่าง:</span><span class="text-sky-300 font-bold">${_esc(m.b.botBar || '3-DB16')}</span></div>` +
        `<div class="flex justify-between"><span class="text-slate-400">เหล็กปลอก:</span><span class="text-slate-200 font-bold">${_esc(m.b.stirrup || 'RB6@0.15')}</span></div>` +
        `<div class="flex justify-between border-t border-slate-800 pt-1 mt-1"><span class="text-slate-400">วัสดุ (f'c / Fy):</span><span class="text-emerald-300">${m.fcKsc} / ${m.fyKsc} ksc</span></div>` +
        `<div class="flex justify-between"><span class="text-slate-400">แอ่นตัวสูงสุด:</span><span class="text-emerald-300">${m.maxDeflMm.toFixed(2)} mm (L/${m.deflRatio})</span></div>` +
        `</div>`;
    }
  }

  function bimOpenBeamInspector(beamIdx) {
    const bList = (typeof beams !== 'undefined' && Array.isArray(beams)) ? beams : [];
    if (beamIdx != null && Number.isFinite(Number(beamIdx))) {
      bimInspectorState.beamIdx = Math.max(0, Math.min(Math.max(0, bList.length - 1), Number(beamIdx)));
    }
    bimInspectorState.open = true;
    const modal = document.getElementById('bim-beam-inspector');
    if (modal) modal.classList.remove('hidden');
    _renderBeamInspectorBody();
  }

  function bimCloseBeamInspector() {
    bimInspectorState.open = false;
    const modal = document.getElementById('bim-beam-inspector');
    if (modal) modal.classList.add('hidden');
  }

  function bimSelectBeamIndex(idx) {
    bimInspectorState.beamIdx = Number(idx) || 0;
    _renderBeamInspectorBody();
  }

  function bimUpdateProbe(frac) {
    bimInspectorState.probeFrac = Math.max(0, Math.min(1, Number(frac) || 0));
    _renderBeamInspectorBody();
  }

  function bimScrubChart(evt, svgEl) {
    if (!evt || !svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const vb = (svgEl.getAttribute('viewBox') || '0 0 580 90').split(/\s+/).map(Number);
    const vbW = vb[2] || 580;
    const padL = Number(svgEl.getAttribute('data-padl')) || 58;
    const plotW = Number(svgEl.getAttribute('data-plotw')) || (vbW - padL - 24);
    const svgX = ((evt.clientX - rect.left) / rect.width) * vbW;
    const frac = Math.max(0, Math.min(1, (svgX - padL) / Math.max(1, plotW)));
    bimUpdateProbe(frac);
  }

  function bimHandleCanvasBeamClick(mx, my) {
    if (typeof beams === 'undefined' || !Array.isArray(beams) || typeof getGridCoords !== 'function') return false;
    const { xs, ys } = getGridCoords();
    const curF = typeof currentFloor !== 'undefined' ? currentFloor : 1;
    let bestIdx = -1, bestDist = 18;
    beams.forEach((b, idx) => {
      if (!b || !b.start || !b.end || (b.floor || 1) !== curF) return;
      const x1 = xs[b.start.i], y1 = ys[b.start.j], x2 = xs[b.end.i], y2 = ys[b.end.j];
      if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) return;
      const dx = x2 - x1, dy = y2 - y1;
      const l2 = dx * dx + dy * dy;
      if (l2 < 1e-6) return;
      const t = Math.max(0, Math.min(1, ((mx - x1) * dx + (my - y1) * dy) / l2));
      const d = Math.hypot(mx - (x1 + t * dx), my - (y1 + t * dy));
      if (d < bestDist) { bestDist = d; bestIdx = idx; }
    });
    if (bestIdx >= 0) {
      bimOpenBeamInspector(bestIdx);
      return true;
    }
    return false;
  }

  // ===========================================================================
  // 4) PIPELINE STATUS STRIP (INPUT -> ANALYSIS -> DESIGN + Rev N) (v11.09)
  // ===========================================================================
  const bimPipelineState = {
    rev: 1,
    lastSig: null,
    inputStatus: 'OK',     // 'OK' | 'EDITED'
    analysisStatus: 'OK',  // 'OK' | 'STALE'
    designStatus: 'OK',    // 'OK' | 'WARN'
    maxDC: 0
  };

  function bimComputeModelSignature() {
    try {
      const f = (typeof footings !== 'undefined' && Array.isArray(footings)) ? footings.map(x => [x.i, x.j, x.type, x.w, x.l, x.h]) : [];
      const c = (typeof columns !== 'undefined' && Array.isArray(columns)) ? columns.map(x => [x.i, x.j, x.floor, x.w, x.h, x.type]) : [];
      const b = (typeof beams !== 'undefined' && Array.isArray(beams)) ? beams.map(x => [x.floor, x.start && x.start.i, x.start && x.start.j, x.end && x.end.i, x.end && x.end.j, x.w, x.h, x.topBar, x.botBar]) : [];
      const sb = (typeof secondaryBeams !== 'undefined' && Array.isArray(secondaryBeams)) ? secondaryBeams.length : 0;
      const s = (typeof slabs !== 'undefined' && Array.isArray(slabs)) ? slabs.map(x => [x.floor, x.i1, x.j1, x.i2, x.j2, x.t, x.type]) : [];
      const gx = (typeof gridX !== 'undefined' && Array.isArray(gridX)) ? gridX : [];
      const gy = (typeof gridY !== 'undefined' && Array.isArray(gridY)) ? gridY : [];
      const cg = (typeof concreteGradeDPT !== 'undefined') ? concreteGradeDPT : 'ค4';
      const dm = (typeof designMethod !== 'undefined') ? designMethod : 'SDM';
      return JSON.stringify({ f, c, b, sb, s, gx, gy, cg, dm });
    } catch (_) {
      return '';
    }
  }

  function _renderPipelineStrip() {
    const strip = document.getElementById('bim-pipeline-strip');
    if (!strip) return;
    const inEl = document.getElementById('bim-pipe-input');
    const anEl = document.getElementById('bim-pipe-analysis');
    const deEl = document.getElementById('bim-pipe-design');
    const rvEl = document.getElementById('bim-pipe-rev');

    if (inEl) {
      const edited = bimPipelineState.inputStatus !== 'OK';
      inEl.textContent = edited ? 'INPUT: แก้ไขแล้ว' : 'INPUT: OK';
      inEl.className = edited
        ? 'px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold whitespace-nowrap'
        : 'px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 font-semibold whitespace-nowrap';
    }
    if (anEl) {
      const stale = bimPipelineState.analysisStatus !== 'OK';
      anEl.textContent = stale ? 'ANALYSIS: รอวิเคราะห์' : 'ANALYSIS: OK';
      anEl.className = stale
        ? 'px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 border border-amber-400/60 font-black whitespace-nowrap hover:bg-amber-500/40 transition cursor-pointer'
        : 'px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 font-semibold whitespace-nowrap hover:bg-emerald-500/25 transition cursor-pointer';
    }
    if (deEl) {
      const warn = bimPipelineState.designStatus !== 'OK';
      const dcTxt = Number.isFinite(bimPipelineState.maxDC) ? bimPipelineState.maxDC.toFixed(2) : '-';
      deEl.textContent = warn ? `DESIGN: WARN (${dcTxt})` : `DESIGN: OK (${dcTxt})`;
      deEl.className = warn
        ? 'px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/45 font-bold whitespace-nowrap'
        : 'px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 font-semibold whitespace-nowrap';
    }
    if (rvEl) {
      rvEl.textContent = `Rev ${bimPipelineState.rev}`;
      rvEl.className = 'px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 border border-slate-700 font-mono font-bold whitespace-nowrap';
    }
  }

  function bimSyncPipelineStatus(maxDC) {
    const sig = bimComputeModelSignature();
    if (Number.isFinite(maxDC)) bimPipelineState.maxDC = maxDC;
    bimPipelineState.designStatus = (bimPipelineState.maxDC > 1.0) ? 'WARN' : 'OK';

    if (bimPipelineState.lastSig === null) {
      bimPipelineState.lastSig = sig;
      bimPipelineState.inputStatus = 'OK';
      bimPipelineState.analysisStatus = 'OK';
    } else if (sig && sig !== bimPipelineState.lastSig) {
      bimPipelineState.lastSig = sig;
      bimPipelineState.rev += 1;
      bimPipelineState.inputStatus = 'EDITED';
      bimPipelineState.analysisStatus = 'STALE';
    }
    _renderPipelineStrip();
  }

  function bimRunPipelineRefresh() {
    bimPipelineState.lastSig = bimComputeModelSignature();
    bimPipelineState.inputStatus = 'OK';
    bimPipelineState.analysisStatus = 'OK';
    if (typeof bimRefreshSanityStrip === 'function') bimRefreshSanityStrip();
    if (typeof bimRefresh3DAnalysisOverlay === 'function') bimRefresh3DAnalysisOverlay();
    _renderPipelineStrip();
  }

  // Expose classic global API
  window.computeModelSanityReport = computeModelSanityReport;
  window.bimRefreshSanityStrip = bimRefreshSanityStrip;
  window.bimToggleSanityDetails = bimToggleSanityDetails;
  window.bim3DLayerState = bim3DLayerState;
  window.bimToggle3DLayer = bimToggle3DLayer;
  window.bimSet3DDisplayMode = bimSet3DDisplayMode;
  window.bimRefresh3DAnalysisOverlay = bimRefresh3DAnalysisOverlay;
  window.bimRefresh3DLegend = bimRefresh3DLegend;
  window.bimPipelineState = bimPipelineState;
  window.bimComputeModelSignature = bimComputeModelSignature;
  window.bimSyncPipelineStatus = bimSyncPipelineStatus;
  window.bimRunPipelineRefresh = bimRunPipelineRefresh;
  window.bimInspectorState = bimInspectorState;
  window.computeBeamInspectorModel = computeBeamInspectorModel;
  window.bimOpenBeamInspector = bimOpenBeamInspector;
  window.bimCloseBeamInspector = bimCloseBeamInspector;
  window.bimSelectBeamIndex = bimSelectBeamIndex;
  window.bimUpdateProbe = bimUpdateProbe;
  window.bimScrubChart = bimScrubChart;
  window.bimHandleCanvasBeamClick = bimHandleCanvasBeamClick;
})();
