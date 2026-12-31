/**
 * RC Plan Pro — 2D Roof Framing Plan (SVG A3 Landscape Sheet)
 * Classic global script (NO ES modules) — file:// & GitHub Pages compatible.
 * Single Source of Truth: Driven directly by calculateRoofSteelModel() in core/roof-steel.js.
 * Zero mutation to calculateBOQ() / core/rc-design.js.
 */
(function initRoofPlan2D(global) {
  'use strict';

  function _rpEsc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function _rpF(n, dec = 2) {
    const v = Number(n);
    return Number.isFinite(v) ? v.toFixed(dec) : '0.00';
  }

  function _rpSafe(n, fallback = 0) {
    const v = Number(n);
    return Number.isFinite(v) ? v : fallback;
  }

  function _rpAlphaLabel(idx) {
    let n = idx;
    let out = '';
    do {
      out = String.fromCharCode(65 + (n % 26)) + out;
      n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    return out;
  }

  function _rpGetVersion() {
    try {
      if (typeof getSerializableProjectData === 'function') {
        const d = getSerializableProjectData();
        if (d && d.version) return 'v' + String(d.version).replace(/^v/i, '');
      }
    } catch (_) {}
    return 'v10.92';
  }

  function _rpGetProjectTitle() {
    try {
      const el = document.getElementById('proj-name') || document.getElementById('project-name');
      if (el && el.value && el.value.trim()) return el.value.trim();
    } catch (_) {}
    return 'RC Plan Pro — อาคาร คสล.';
  }

  /**
   * Render print-ready A3 Landscape CAD-style 2D Roof Framing Plan SVG
   * viewBox="0 0 1190 842"
   * @param {Object} options { showPurlins?: boolean, showLabels?: boolean, overrides?: Object }
   * @returns {string} Complete <svg> markup
   */
  function renderRoofPlan2DSVG(options) {
    const opts = options || {};
    const showPurlins = opts.showPurlins !== false;
    const showLabels = opts.showLabels !== false;

    if (typeof calculateRoofSteelModel !== 'function') {
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1190 842" width="100%" style="background:#fff"><text x="595" y="421" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#b91c1c">ไม่พบโมดูล core/roof-steel.js</text></svg>';
    }

    const model = calculateRoofSteelModel(opts.overrides || null);
    const cfg = model.config;
    const fp = model.footprint;
    const elev = model.elevations;
    const areas = model.areas;
    const qto = model.qto;
    const members = Array.isArray(model.members) ? model.members : [];

    const ov = _rpSafe(cfg.overhangM, 1.0);
    const minX = _rpSafe(fp.minX, 0);
    const maxX = _rpSafe(fp.maxX, 8);
    const minZ = _rpSafe(fp.minZ, 0);
    const maxZ = _rpSafe(fp.maxZ, 8);
    const widthX = Math.max(1, maxX - minX);
    const lengthZ = Math.max(1, maxZ - minZ);

    const eaveMinX = minX - ov;
    const eaveMaxX = maxX + ov;
    const eaveMinZ = minZ - ov;
    const eaveMaxZ = maxZ + ov;
    const totalW = Math.max(1, eaveMaxX - eaveMinX);
    const totalL = Math.max(1, eaveMaxZ - eaveMinZ);

    // A3 Landscape layout: 1190 x 842
    // Left drawing canvas: x = 22..848 (w = 826), y = 22..820 (h = 798)
    // Right info/legend/title panel: x = 858..1168 (w = 310), y = 22..820 (h = 798)
    const drawX0 = 22, drawY0 = 22, drawW = 826, drawH = 798;
    const padL = 108, padR = 108, padT = 102, padB = 102;
    const innerW = drawW - padL - padR;
    const innerH = drawH - padT - padB;
    const scale = Math.min(innerW / totalW, innerH / totalL);

    const contentW = totalW * scale;
    const contentH = totalL * scale;
    const offX = drawX0 + padL + (innerW - contentW) * 0.5;
    const offY = drawY0 + padT + (innerH - contentH) * 0.5;

    const px = (wx) => _rpSafe(offX + (wx - eaveMinX) * scale, offX);
    const py = (wz) => _rpSafe(offY + (wz - eaveMinZ) * scale, offY);

    const parts = [];
    const push = (s) => parts.push(s);

    push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1190 842" data-roof-type="${_rpEsc(cfg.roofType)}" data-show-purlins="${showPurlins ? '1' : '0'}" style="width:100%;height:auto;background:#ffffff;display:block;font-family:'Sarabun','Noto Sans Thai','Segoe UI',Arial,sans-serif;">`);

    // Defs (arrowheads & subtle grid pattern)
    push(`<defs>
      <marker id="rp2d-arrow-slope" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#0f172a"/>
      </marker>
      <marker id="rp2d-dot" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5">
        <circle cx="4" cy="4" r="3" fill="#0f172a"/>
      </marker>
      <marker id="rp2d-tick" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M 1 7 L 7 1" stroke="#475569" stroke-width="1.5"/>
      </marker>
    </defs>`);

    // Sheet White Background & Double Border
    push(`<rect x="0" y="0" width="1190" height="842" fill="#ffffff"/>`);
    push(`<rect x="12" y="12" width="1166" height="818" fill="none" stroke="#0f172a" stroke-width="2"/>`);
    push(`<rect x="17" y="17" width="1156" height="808" fill="none" stroke="#64748b" stroke-width="0.7"/>`);

    // Drawing frame & Right Panel divider
    push(`<rect x="${drawX0}" y="${drawY0}" width="${drawW}" height="${drawH}" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>`);
    push(`<rect x="858" y="22" width="310" height="798" fill="#f8fafc" stroke="#0f172a" stroke-width="1.2"/>`);

    // Watermark / Draft Header Pill inside drawing area
    const roofTypeTh = cfg.roofType === 'hip' ? 'ทรงปั้นหยา (HIP ROOF)'
      : cfg.roofType === 'monopitch' ? 'ทรงหมาแหงน (MONOPITCH ROOF)'
      : 'ทรงจั่ว (GABLE ROOF)';
    push(`<g id="rp2d-header-bar">
      <rect x="${drawX0 + 10}" y="${drawY0 + 8}" width="312" height="24" rx="4" fill="#f1f5f9" stroke="#94a3b8" stroke-width="0.9"/>
      <text x="${drawX0 + 18}" y="${drawY0 + 24}" font-size="11.5" font-weight="700" fill="#0f172a">แปลนโครงสร้างหลังคา — ${_rpEsc(roofTypeTh)}</text>
      <rect x="${drawX0 + drawW - 144}" y="${drawY0 + 8}" width="134" height="24" rx="4" fill="#fef2f2" stroke="#dc2626" stroke-width="1.1"/>
      <text x="${drawX0 + drawW - 77}" y="${drawY0 + 24}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#b91c1c">NOT FOR ISSUE</text>
    </g>`);

    // -------------------------------------------------------------------------
    // 1) GRID LINES, BUBBLES & BAY/OVERALL DIMENSIONS
    // -------------------------------------------------------------------------
    const gxPos = (Array.isArray(fp.gridXPos) && fp.gridXPos.length >= 2) ? fp.gridXPos : [minX, maxX];
    const gzPos = (Array.isArray(fp.gridZPos) && fp.gridZPos.length >= 2) ? fp.gridZPos : [minZ, maxZ];

    const gridTopY = py(eaveMinZ) - 44;
    const gridBotY = py(eaveMaxZ) + 44;
    const gridLeftX = px(eaveMinX) - 44;
    const gridRightX = px(eaveMaxX) + 44;

    push(`<g id="rp2d-grids">`);
    // X-grids (A, B, C...)
    for (let i = 0; i < gxPos.length; i++) {
      const sx = px(gxPos[i]);
      const lbl = _rpAlphaLabel(i);
      push(`<line x1="${_rpF(sx, 1)}" y1="${_rpF(gridTopY + 12, 1)}" x2="${_rpF(sx, 1)}" y2="${_rpF(gridBotY - 12, 1)}" stroke="#94a3b8" stroke-width="0.75" stroke-dasharray="8,4,2,4"/>`);
      // Top bubble
      push(`<circle cx="${_rpF(sx, 1)}" cy="${_rpF(gridTopY, 1)}" r="11" fill="#ffffff" stroke="#0f172a" stroke-width="1.1"/>`);
      push(`<text x="${_rpF(sx, 1)}" y="${_rpF(gridTopY + 4, 1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">${_rpEsc(lbl)}</text>`);
      // Bottom bubble
      push(`<circle cx="${_rpF(sx, 1)}" cy="${_rpF(gridBotY, 1)}" r="11" fill="#ffffff" stroke="#0f172a" stroke-width="1.1"/>`);
      push(`<text x="${_rpF(sx, 1)}" y="${_rpF(gridBotY + 4, 1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">${_rpEsc(lbl)}</text>`);
    }

    // Y-grids (1, 2, 3...)
    for (let j = 0; j < gzPos.length; j++) {
      const sy = py(gzPos[j]);
      const lbl = String(j + 1);
      push(`<line x1="${_rpF(gridLeftX + 12, 1)}" y1="${_rpF(sy, 1)}" x2="${_rpF(gridRightX - 12, 1)}" y2="${_rpF(sy, 1)}" stroke="#94a3b8" stroke-width="0.75" stroke-dasharray="8,4,2,4"/>`);
      // Left bubble
      push(`<circle cx="${_rpF(gridLeftX, 1)}" cy="${_rpF(sy, 1)}" r="11" fill="#ffffff" stroke="#0f172a" stroke-width="1.1"/>`);
      push(`<text x="${_rpF(gridLeftX, 1)}" y="${_rpF(sy + 4, 1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">${_rpEsc(lbl)}</text>`);
      // Right bubble
      push(`<circle cx="${_rpF(gridRightX, 1)}" cy="${_rpF(sy, 1)}" r="11" fill="#ffffff" stroke="#0f172a" stroke-width="1.1"/>`);
      push(`<text x="${_rpF(gridRightX, 1)}" y="${_rpF(sy + 4, 1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">${_rpEsc(lbl)}</text>`);
    }

    // Helper for horizontal/vertical dimension line
    function drawDimH(x1, x2, y, label, color) {
      const c = color || '#334155';
      const xm = (x1 + x2) * 0.5;
      push(`<line x1="${_rpF(x1, 1)}" y1="${_rpF(y - 4, 1)}" x2="${_rpF(x1, 1)}" y2="${_rpF(y + 4, 1)}" stroke="${c}" stroke-width="0.9"/>`);
      push(`<line x1="${_rpF(x2, 1)}" y1="${_rpF(y - 4, 1)}" x2="${_rpF(x2, 1)}" y2="${_rpF(y + 4, 1)}" stroke="${c}" stroke-width="0.9"/>`);
      push(`<line x1="${_rpF(x1, 1)}" y1="${_rpF(y, 1)}" x2="${_rpF(x2, 1)}" y2="${_rpF(y, 1)}" stroke="${c}" stroke-width="0.9" marker-start="url(#rp2d-tick)" marker-end="url(#rp2d-tick)"/>`);
      const lw = Math.max(28, label.length * 5.6 + 6);
      push(`<rect x="${_rpF(xm - lw * 0.5, 1)}" y="${_rpF(y - 12.5, 1)}" width="${_rpF(lw, 1)}" height="11.5" rx="2" fill="#ffffff"/>`);
      push(`<text x="${_rpF(xm, 1)}" y="${_rpF(y - 3.5, 1)}" text-anchor="middle" font-size="9.5" font-weight="600" fill="${c}">${_rpEsc(label)}</text>`);
    }

    function drawDimV(y1, y2, x, label, color) {
      const c = color || '#334155';
      const ym = (y1 + y2) * 0.5;
      push(`<line x1="${_rpF(x - 4, 1)}" y1="${_rpF(y1, 1)}" x2="${_rpF(x + 4, 1)}" y2="${_rpF(y1, 1)}" stroke="${c}" stroke-width="0.9"/>`);
      push(`<line x1="${_rpF(x - 4, 1)}" y1="${_rpF(y2, 1)}" x2="${_rpF(x + 4, 1)}" y2="${_rpF(y2, 1)}" stroke="${c}" stroke-width="0.9"/>`);
      push(`<line x1="${_rpF(x, 1)}" y1="${_rpF(y1, 1)}" x2="${_rpF(x, 1)}" y2="${_rpF(y2, 1)}" stroke="${c}" stroke-width="0.9" marker-start="url(#rp2d-tick)" marker-end="url(#rp2d-tick)"/>`);
      push(`<g transform="translate(${_rpF(x - 4, 1)},${_rpF(ym, 1)}) rotate(-90)">`);
      const lw = Math.max(28, label.length * 5.6 + 6);
      push(`<rect x="${_rpF(-lw * 0.5, 1)}" y="-10" width="${_rpF(lw, 1)}" height="11" rx="2" fill="#ffffff"/>`);
      push(`<text x="0" y="-1.5" text-anchor="middle" font-size="9.5" font-weight="600" fill="${c}">${_rpEsc(label)}</text>`);
      push(`</g>`);
    }

    if (showLabels) {
      // Top bay-by-bay & overall X dimensions
      const dimTopBayY = py(eaveMinZ) - 18;
      const dimBotAllY = py(eaveMaxZ) + 22;
      for (let i = 0; i < gxPos.length - 1; i++) {
        drawDimH(px(gxPos[i]), px(gxPos[i + 1]), dimTopBayY, _rpF(gxPos[i + 1] - gxPos[i], 2));
      }
      drawDimH(px(minX), px(maxX), dimBotAllY, `ช่วงอาคาร ${_rpF(widthX, 2)} ม.`, '#0f172a');

      // Left bay-by-bay & right overall Z dimensions
      const dimLeftBayX = px(eaveMinX) - 18;
      const dimRightAllX = px(eaveMaxX) + 22;
      for (let j = 0; j < gzPos.length - 1; j++) {
        drawDimV(py(gzPos[j]), py(gzPos[j + 1]), dimLeftBayX, _rpF(gzPos[j + 1] - gzPos[j], 2));
      }
      drawDimV(py(minZ), py(maxZ), dimRightAllX, `ช่วงอาคาร ${_rpF(lengthZ, 2)} ม.`, '#0f172a');

      // Overhang callouts on all 4 sides when overhang > 0
      if (ov > 0.01) {
        const ovLbl = `ชายคา ${_rpF(ov, 2)}`;
        // Left & Right overhangs along top dim line
        drawDimH(px(eaveMinX), px(minX), dimTopBayY, _rpF(ov, 2), '#0369a1');
        drawDimH(px(maxX), px(eaveMaxX), dimTopBayY, _rpF(ov, 2), '#0369a1');
        // Top & Bottom overhangs along left dim line
        drawDimV(py(eaveMinZ), py(minZ), dimLeftBayX, _rpF(ov, 2), '#0369a1');
        drawDimV(py(maxZ), py(eaveMaxZ), dimLeftBayX, _rpF(ov, 2), '#0369a1');
        // Small explicit overhang tag at top-left corner
        push(`<text x="${_rpF(px(eaveMinX) + 4, 1)}" y="${_rpF(py(eaveMinZ) - 4, 1)}" font-size="9" font-weight="700" fill="#0369a1">${_rpEsc(ovLbl)} ม. (รอบอาคาร)</text>`);
      }
    }
    push(`</g>`);

    // -------------------------------------------------------------------------
    // 2) EAVE OUTLINE & RING BEAM (BUILDING FOOTPRINT)
    // -------------------------------------------------------------------------
    const bx1 = px(minX), by1 = py(minZ), bw = px(maxX) - bx1, bh = py(maxZ) - by1;
    const ex1 = px(eaveMinX), ey1 = py(eaveMinZ), ew = px(eaveMaxX) - ex1, eh = py(eaveMaxZ) - ey1;

    push(`<g id="rp2d-outlines">`);
    // Eave perimeter (outer dashed)
    push(`<rect x="${_rpF(ex1, 1)}" y="${_rpF(ey1, 1)}" width="${_rpF(ew, 1)}" height="${_rpF(eh, 1)}" fill="#f8fafc" fill-opacity="0.55" stroke="#0f172a" stroke-width="1.6" stroke-dasharray="8,4"/>`);
    // Ring beam / building footprint
    push(`<rect x="${_rpF(bx1, 1)}" y="${_rpF(by1, 1)}" width="${_rpF(bw, 1)}" height="${_rpF(bh, 1)}" fill="#e2e8f0" fill-opacity="0.22" stroke="#334155" stroke-width="2.2"/>`);
    if (showLabels) {
      const rbTag = cfg.ringBeamType === 'steel_2c' ? `คานอะเส 2×C (${cfg.ridgeSec})`
        : cfg.ringBeamType === 'steel_box' ? `คานอะเส Box (${cfg.ridgeSec})`
        : 'คานอะเส คสล. (RB1)';
      const rbTxt = `${rbTag}  EL +${_rpF(elev.ringBeamEl, 2)}`;
      const rw = Math.max(128, rbTxt.length * 5.2 + 12);
      push(`<rect x="${_rpF(bx1 + 6, 1)}" y="${_rpF(by1 + bh - 18, 1)}" width="${_rpF(rw, 1)}" height="14" rx="2.5" fill="#ffffff" fill-opacity="0.92" stroke="#64748b" stroke-width="0.7"/>`);
      push(`<text x="${_rpF(bx1 + 11, 1)}" y="${_rpF(by1 + bh - 8, 1)}" font-size="9.5" font-weight="700" fill="#1e293b">${_rpEsc(rbTxt)}</text>`);
    }
    push(`</g>`);

    // -------------------------------------------------------------------------
    // 3) FRAMING MEMBERS DIRECTLY FROM calculateRoofSteelModel().members
    // -------------------------------------------------------------------------
    const purlins = [];
    const rafters = [];
    const hips = [];
    const ridges = [];
    const kingPosts = [];

    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      if (m.role === 'purlin') purlins.push(m);
      else if (m.role === 'rafter') rafters.push(m);
      else if (m.role === 'hip') hips.push(m);
      else if (m.role === 'ridge') ridges.push(m);
      else if (m.role === 'kingPost') {
        const planLen = Math.hypot(m.x2 - m.x1, m.z2 - m.z1);
        const vertLen = Math.abs(m.y2 - m.y1);
        if (planLen < 0.08 && vertLen > 0.05) {
          kingPosts.push(m);
        }
      }
    }

    // Layer A: Purlins (toggleable)
    push(`<g id="rp2d-purlins">`);
    if (showPurlins) {
      for (let i = 0; i < purlins.length; i++) {
        const m = purlins[i];
        push(`<line x1="${_rpF(px(m.x1), 1)}" y1="${_rpF(py(m.z1), 1)}" x2="${_rpF(px(m.x2), 1)}" y2="${_rpF(py(m.z2), 1)}" stroke="#3b82f6" stroke-width="1.0" stroke-dasharray="5,3" opacity="0.88"/>`);
      }
    }
    push(`</g>`);

    // Layer B: Rafters
    push(`<g id="rp2d-rafters">`);
    for (let i = 0; i < rafters.length; i++) {
      const m = rafters[i];
      push(`<line x1="${_rpF(px(m.x1), 1)}" y1="${_rpF(py(m.z1), 1)}" x2="${_rpF(px(m.x2), 1)}" y2="${_rpF(py(m.z2), 1)}" stroke="#1d4ed8" stroke-width="1.8" stroke-linecap="round"/>`);
    }
    push(`</g>`);

    // Layer C: Hip Rafters
    push(`<g id="rp2d-hips">`);
    for (let i = 0; i < hips.length; i++) {
      const m = hips[i];
      push(`<line x1="${_rpF(px(m.x1), 1)}" y1="${_rpF(py(m.z1), 1)}" x2="${_rpF(px(m.x2), 1)}" y2="${_rpF(py(m.z2), 1)}" stroke="#b91c1c" stroke-width="2.8" stroke-linecap="round"/>`);
    }
    push(`</g>`);

    // Layer D: Ridge (double parallel line if 2xC enabled)
    push(`<g id="rp2d-ridges">`);
    for (let i = 0; i < ridges.length; i++) {
      const m = ridges[i];
      const x1 = px(m.x1), y1 = py(m.z1), x2 = px(m.x2), y2 = py(m.z2);
      const dx = x2 - x1, dy = y2 - y1;
      const d = Math.hypot(dx, dy);
      if (d < 0.5) continue;
      if (m.isDouble) {
        const nx = (-dy / d) * 2.1;
        const ny = (dx / d) * 2.1;
        push(`<line x1="${_rpF(x1 + nx, 1)}" y1="${_rpF(y1 + ny, 1)}" x2="${_rpF(x2 + nx, 1)}" y2="${_rpF(y2 + ny, 1)}" stroke="#7f1d1d" stroke-width="2.1" stroke-linecap="round"/>`);
        push(`<line x1="${_rpF(x1 - nx, 1)}" y1="${_rpF(y1 - ny, 1)}" x2="${_rpF(x2 - nx, 1)}" y2="${_rpF(y2 - ny, 1)}" stroke="#7f1d1d" stroke-width="2.1" stroke-linecap="round"/>`);
      } else {
        push(`<line x1="${_rpF(x1, 1)}" y1="${_rpF(y1, 1)}" x2="${_rpF(x2, 1)}" y2="${_rpF(y2, 1)}" stroke="#7f1d1d" stroke-width="3.4" stroke-linecap="round"/>`);
      }
    }
    push(`</g>`);

    // Layer E: King Post markers (square with X)
    push(`<g id="rp2d-kingposts">`);
    for (let i = 0; i < kingPosts.length; i++) {
      const m = kingPosts[i];
      const cx = px(m.x1), cy = py(m.z1);
      const r = 5.5;
      push(`<rect x="${_rpF(cx - r, 1)}" y="${_rpF(cy - r, 1)}" width="${_rpF(r * 2, 1)}" height="${_rpF(r * 2, 1)}" fill="#ffffff" stroke="#0f172a" stroke-width="1.3"/>`);
      push(`<line x1="${_rpF(cx - r, 1)}" y1="${_rpF(cy - r, 1)}" x2="${_rpF(cx + r, 1)}" y2="${_rpF(cy + r, 1)}" stroke="#dc2626" stroke-width="1.1"/>`);
      push(`<line x1="${_rpF(cx + r, 1)}" y1="${_rpF(cy - r, 1)}" x2="${_rpF(cx - r, 1)}" y2="${_rpF(cy + r, 1)}" stroke="#dc2626" stroke-width="1.1"/>`);
    }
    push(`</g>`);

    // -------------------------------------------------------------------------
    // 4) SLOPE ARROWS (ทิศทางลาดเอียง)
    // -------------------------------------------------------------------------
    const ridgeAlongX = widthX >= lengthZ;
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;
    const slopeLbl = `SLOPE ${_rpF(cfg.pitchDeg, 0)}°`;

    function drawSlopeArrow(wx1, wz1, wx2, wz2) {
      const ax1 = px(wx1), ay1 = py(wz1), ax2 = px(wx2), ay2 = py(wz2);
      const mx = (ax1 + ax2) * 0.5, my = (ay1 + ay2) * 0.5;
      push(`<line x1="${_rpF(ax1, 1)}" y1="${_rpF(ay1, 1)}" x2="${_rpF(ax2, 1)}" y2="${_rpF(ay2, 1)}" stroke="#0f172a" stroke-width="1.7" marker-end="url(#rp2d-arrow-slope)"/>`);
      push(`<rect x="${_rpF(mx - 31, 1)}" y="${_rpF(my - 8, 1)}" width="62" height="15" rx="3" fill="#ffffff" fill-opacity="0.92" stroke="#94a3b8" stroke-width="0.7"/>`);
      push(`<text x="${_rpF(mx, 1)}" y="${_rpF(my + 3, 1)}" text-anchor="middle" font-size="9" font-weight="800" fill="#0f172a">${_rpEsc(slopeLbl)}</text>`);
    }

    push(`<g id="rp2d-slope-arrows">`);
    const spanStep = Math.max(0.8, Math.min(widthX, lengthZ) * 0.28);
    if (cfg.roofType === 'gable') {
      if (ridgeAlongX) {
        drawSlopeArrow(midX, midZ - spanStep * 0.25, midX, midZ - spanStep * 1.15);
        drawSlopeArrow(midX, midZ + spanStep * 0.25, midX, midZ + spanStep * 1.15);
      } else {
        drawSlopeArrow(midX - spanStep * 0.25, midZ, midX - spanStep * 1.15, midZ);
        drawSlopeArrow(midX + spanStep * 0.25, midZ, midX + spanStep * 1.15, midZ);
      }
    } else if (cfg.roofType === 'hip') {
      if (ridgeAlongX) {
        drawSlopeArrow(midX, midZ - spanStep * 0.22, midX, midZ - spanStep * 1.12);
        drawSlopeArrow(midX, midZ + spanStep * 0.22, midX, midZ + spanStep * 1.12);
        drawSlopeArrow(minX + spanStep * 0.75, midZ, minX - ov * 0.25, midZ);
        drawSlopeArrow(maxX - spanStep * 0.75, midZ, maxX + ov * 0.25, midZ);
      } else {
        drawSlopeArrow(midX - spanStep * 0.22, midZ, midX - spanStep * 1.12, midZ);
        drawSlopeArrow(midX + spanStep * 0.22, midZ, midX + spanStep * 1.12, midZ);
        drawSlopeArrow(midX, minZ + spanStep * 0.75, midX, minZ - ov * 0.25);
        drawSlopeArrow(midX, maxZ - spanStep * 0.75, midX, maxZ + ov * 0.25);
      }
    } else {
      // monopitch: high side (shortMin) -> low side (shortMax)
      if (ridgeAlongX) {
        drawSlopeArrow(midX, midZ - spanStep * 0.65, midX, midZ + spanStep * 0.65);
      } else {
        drawSlopeArrow(midX - spanStep * 0.65, midZ, midX + spanStep * 0.65, midZ);
      }
    }
    push(`</g>`);

    // -------------------------------------------------------------------------
    // 5) NON-OVERLAPPING REPRESENTATIVE LEADER CALLOUTS
    // -------------------------------------------------------------------------
    push(`<g id="rp2d-callouts">`);
    if (showLabels) {
      function drawCallout(tx, ty, lx, ly, text, strokeCol) {
        const sc = strokeCol || '#0f172a';
        const wBox = Math.max(88, text.length * 5.2 + 12);
        const alignRight = lx < tx;
        const rx = alignRight ? (lx - wBox) : lx;
        push(`<polyline points="${_rpF(tx, 1)},${_rpF(ty, 1)} ${_rpF(lx, 1)},${_rpF(ly, 1)}" fill="none" stroke="${sc}" stroke-width="1.0" marker-start="url(#rp2d-dot)"/>`);
        push(`<rect x="${_rpF(rx, 1)}" y="${_rpF(ly - 10, 1)}" width="${_rpF(wBox, 1)}" height="18" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="${sc}" stroke-width="0.9"/>`);
        push(`<text x="${_rpF(rx + 6, 1)}" y="${_rpF(ly + 2.5, 1)}" font-size="9.2" font-weight="700" fill="${sc}">${_rpEsc(text)}</text>`);
      }

      // 1. Ridge callout (top-right inside frame)
      if (ridges.length > 0) {
        const r0 = ridges[0];
        const rx = (px(r0.x1) + px(r0.x2)) * 0.5;
        const ry = (py(r0.z1) + py(r0.z2)) * 0.5;
        const rLbl = `อกไก่ ${cfg.ridgeDoubleC ? '2×' : ''}${cfg.ridgeSec} (EL +${_rpF(elev.ridgeEl, 2)})`;
        drawCallout(rx, ry, Math.min(drawX0 + drawW - 190, rx + 42), Math.max(drawY0 + 52, ry - 44), rLbl, '#7f1d1d');
      }

      // 2. Hip rafter callout (if hip — upper-left diagonal)
      if (hips.length > 0) {
        const h0 = hips[0];
        const hx = px(h0.x1) * 0.42 + px(h0.x2) * 0.58;
        const hy = py(h0.z1) * 0.42 + py(h0.z2) * 0.58;
        drawCallout(hx, hy, Math.max(drawX0 + 165, hx - 30), Math.max(drawY0 + 62, hy - 22), `ตะเข้สัน ${cfg.hipSec}`, '#b91c1c');
      }

      // 3. Rafter callout (upper-right / opposite side from hip callout to guarantee zero overlap)
      if (rafters.length > 0) {
        const rf = hips.length > 0
          ? rafters[Math.min(rafters.length - 2, Math.max(0, Math.floor(rafters.length * 0.65)))]
          : rafters[Math.min(2, rafters.length - 1)];
        const fx = px(rf.x1) * 0.65 + px(rf.x2) * 0.35;
        const fy = py(rf.z1) * 0.65 + py(rf.z2) * 0.35;
        const lxR = hips.length > 0 ? Math.min(drawX0 + drawW - 195, fx + 26) : Math.max(drawX0 + 175, fx - 22);
        const lyR = hips.length > 0 ? Math.max(drawY0 + 54, fy - 28) : Math.min(drawY0 + drawH - 42, fy + 38);
        drawCallout(fx, fy, lxR, lyR, `จันทัน ${cfg.rafterSec} @${_rpF(cfg.rafterSpacingM, 2)}`, '#1d4ed8');
      }

      // 4. Purlin callout (when purlins shown)
      if (showPurlins && purlins.length > 0) {
        const pf = purlins[Math.min(1, purlins.length - 1)];
        const ux = px(pf.x1) * 0.3 + px(pf.x2) * 0.7;
        const uy = py(pf.z1) * 0.3 + py(pf.z2) * 0.7;
        drawCallout(ux, uy, Math.min(drawX0 + drawW - 175, ux + 26), Math.min(drawY0 + drawH - 34, uy + 34), `แป ${cfg.purlinSec} @${_rpF(cfg.purlinSpacingM, 2)}`, '#2563eb');
      }
    }
    push(`</g>`);

    // -------------------------------------------------------------------------
    // 6) RIGHT PANEL: LEGEND, COMPACT QTO, NOTES & CAD TITLE BLOCK
    // -------------------------------------------------------------------------
    const px0 = 870, pw = 286;
    let cy = 36;

    // Section A: Legend
    push(`<g id="rp2d-legend">`);
    push(`<rect x="${px0}" y="${cy}" width="${pw}" height="156" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>`);
    push(`<rect x="${px0}" y="${cy}" width="${pw}" height="22" rx="4" fill="#0f172a"/>`);
    push(`<text x="${px0 + 10}" y="${cy + 15}" font-size="10.5" font-weight="800" fill="#ffffff">สัญลักษณ์โครงหลังคา (LEGEND)</text>`);
    cy += 36;

    const legRow = (drawSym, label) => {
      push(drawSym);
      push(`<text x="${px0 + 54}" y="${cy + 3}" font-size="9.8" font-weight="600" fill="#1e293b">${_rpEsc(label)}</text>`);
      cy += 20;
    };

    legRow(
      cfg.ridgeDoubleC
        ? `<line x1="${px0 + 10}" y1="${cy - 2}" x2="${px0 + 44}" y2="${cy - 2}" stroke="#7f1d1d" stroke-width="2"/><line x1="${px0 + 10}" y1="${cy + 2}" x2="${px0 + 44}" y2="${cy + 2}" stroke="#7f1d1d" stroke-width="2"/>`
        : `<line x1="${px0 + 10}" y1="${cy}" x2="${px0 + 44}" y2="${cy}" stroke="#7f1d1d" stroke-width="3.2"/>`,
      `อกไก่ (${cfg.ridgeDoubleC ? '2×' : ''}${cfg.ridgeSec})`
    );
    legRow(`<line x1="${px0 + 10}" y1="${cy}" x2="${px0 + 44}" y2="${cy}" stroke="#b91c1c" stroke-width="2.6"/>`, `ตะเข้สัน (${cfg.hipSec})`);
    legRow(`<line x1="${px0 + 10}" y1="${cy}" x2="${px0 + 44}" y2="${cy}" stroke="#1d4ed8" stroke-width="1.8"/>`, `จันทัน (${cfg.rafterSec} @${_rpF(cfg.rafterSpacingM, 2)})`);
    legRow(`<line x1="${px0 + 10}" y1="${cy}" x2="${px0 + 44}" y2="${cy}" stroke="#3b82f6" stroke-width="1.1" stroke-dasharray="5,3"/>`, `แป (${cfg.purlinSec} @${_rpF(cfg.purlinSpacingM, 2)})`);
    legRow(`<line x1="${px0 + 10}" y1="${cy}" x2="${px0 + 44}" y2="${cy}" stroke="#0f172a" stroke-width="1.5" stroke-dasharray="6,3"/>`, `แนวชายคายื่น (${_rpF(ov, 2)} ม.)`);
    legRow(
      `<rect x="${px0 + 22}" y="${cy - 5}" width="10" height="10" fill="#fff" stroke="#0f172a" stroke-width="1.2"/><line x1="${px0 + 22}" y1="${cy - 5}" x2="${px0 + 32}" y2="${cy + 5}" stroke="#dc2626" stroke-width="1"/><line x1="${px0 + 32}" y1="${cy - 5}" x2="${px0 + 22}" y2="${cy + 5}" stroke="#dc2626" stroke-width="1"/>`,
      `เหล็กดั้ง (${cfg.kingPostSec})`
    );
    push(`</g>`);

    // Section B: Compact Summary & QTO Table
    cy = 204;
    push(`<g id="rp2d-qto-panel">`);
    push(`<rect x="${px0}" y="${cy}" width="${pw}" height="328" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1"/>`);
    push(`<rect x="${px0}" y="${cy}" width="${pw}" height="22" rx="4" fill="#1e3a8a"/>`);
    push(`<text x="${px0 + 10}" y="${cy + 15}" font-size="10.5" font-weight="800" fill="#ffffff">สรุปปริมาณงานหลังคา (ROOF QTO)</text>`);
    cy += 34;

    const kvRow = (k, v, bold) => {
      push(`<text x="${px0 + 10}" y="${cy}" font-size="9.6" fill="#475569">${_rpEsc(k)}</text>`);
      push(`<text x="${px0 + pw - 10}" y="${cy}" text-anchor="end" font-size="9.8" font-weight="${bold ? '800' : '700'}" fill="#0f172a">${_rpEsc(v)}</text>`);
      push(`<line x1="${px0 + 8}" y1="${cy + 5}" x2="${px0 + pw - 8}" y2="${cy + 5}" stroke="#e2e8f0" stroke-width="0.7"/>`);
      cy += 18;
    };

    kvRow('ระดับคานอะเส (Ring Beam EL)', `+${_rpF(elev.ringBeamEl, 2)} ม.`);
    kvRow('ระดับสันอกไก่ (Ridge EL)', `+${_rpF(elev.ridgeEl, 2)} ม.`);
    kvRow('ความชัน / ชายคายื่น', `${_rpF(cfg.pitchDeg, 0)}° / ${_rpF(ov, 2)} ม.`);
    kvRow('พื้นที่มุงลาดเอียง', `${_rpF(areas.slopedAreaM2, 2)} ตร.ม.`);
    kvRow('วัสดุมุงหลังคา', cfg.coveringLabel || cfg.covering || 'RF1');
    kvRow('น้ำหนักเหล็กรวม (สุทธิ)', `${_rpF(qto.grandWeightKg, 1)} กก.`, true);
    kvRow(`สั่งซื้อเส้น 6.0 ม. (+${_rpF(qto.wastePct, 0)}%)`, `${qto.grandStockBars6m} เส้น`, true);

    // Compact breakdown table
    cy += 4;
    push(`<rect x="${px0 + 6}" y="${cy - 11}" width="${pw - 12}" height="16" fill="#f1f5f9"/>`);
    push(`<text x="${px0 + 10}" y="${cy}" font-size="8.6" font-weight="800" fill="#334155">รายการ</text>`);
    push(`<text x="${px0 + 168}" y="${cy}" text-anchor="end" font-size="8.6" font-weight="800" fill="#334155">ยาว(ม.)</text>`);
    push(`<text x="${px0 + 225}" y="${cy}" text-anchor="end" font-size="8.6" font-weight="800" fill="#334155">นน.(กก.)</text>`);
    push(`<text x="${px0 + pw - 10}" y="${cy}" text-anchor="end" font-size="8.6" font-weight="800" fill="#334155">6ม.</text>`);
    cy += 15;

    const combinedRows = (Array.isArray(qto.rows) ? qto.rows : []).concat(
      Array.isArray(qto.connections) ? qto.connections.map(c => ({
        roleLabel: c.role === 'basePlate' ? `เพลท ${c.secCode.replace(/^PL\s*/, '')}` : 'ขา J-Bolt Ø12',
        totalLenM: c.lengthM,
        totalWeightKg: c.totalWeightKg,
        stockBars6m: c.stockBars6m,
        stockDisplay: c.stockDisplay,
        isHardware: true
      })) : []
    );
    const qRows = combinedRows.slice(0, 8);
    for (let i = 0; i < qRows.length; i++) {
      const r = qRows[i];
      const shortName = String(r.roleLabel || r.role || '').replace(/\s*\([^)]*\)/g, '').slice(0, 18);
      const lenTxt = (r.isHardware || r.totalLenM == null) ? '—' : _rpF(r.totalLenM, 1);
      const qtyTxt = r.isHardware ? (r.stockDisplay || '—') : String(r.stockBars6m);
      push(`<text x="${px0 + 10}" y="${cy}" font-size="8.3" fill="#0f172a">${_rpEsc(shortName)}</text>`);
      push(`<text x="${px0 + 168}" y="${cy}" text-anchor="end" font-size="8.3" fill="#334155">${_rpEsc(lenTxt)}</text>`);
      push(`<text x="${px0 + 225}" y="${cy}" text-anchor="end" font-size="8.3" fill="#334155">${_rpF(r.totalWeightKg, 1)}</text>`);
      push(`<text x="${px0 + pw - 10}" y="${cy}" text-anchor="end" font-size="8.3" font-weight="700" fill="${r.isHardware ? '#0369a1' : '#0f172a'}">${_rpEsc(qtyTxt)}</text>`);
      cy += 13.5;
    }
    push(`</g>`);

    // Section C: Engineering Notes
    cy = 544;
    push(`<g id="rp2d-notes">`);
    push(`<rect x="${px0}" y="${cy}" width="${pw}" height="96" rx="4" fill="#fffbeb" stroke="#f59e0b" stroke-width="1"/>`);
    push(`<text x="${px0 + 10}" y="${cy + 16}" font-size="9.8" font-weight="800" fill="#92400e">หมายเหตุ (NOTES)</text>`);
    push(`<text x="${px0 + 10}" y="${cy + 32}" font-size="8.8" fill="#451a03">1. ระยะหน่วยเป็นเมตร (เว้นระบุเป็นอย่างอื่น)</text>`);
    push(`<text x="${px0 + 10}" y="${cy + 46}" font-size="8.8" fill="#451a03">2. เส้น 2D ซิงก์ตรงกับโมเดลหลังคา 3D และ QTO 100%</text>`);
    push(`<text x="${px0 + 10}" y="${cy + 60}" font-size="8.8" fill="#451a03">3. รอยเชื่อม / แผ่นเพลตยึดหัวเสา * รอวิศวกรยืนยัน</text>`);
    push(`<text x="${px0 + 10}" y="${cy + 78}" font-size="9.0" font-weight="800" fill="#b91c1c">ฉบับร่าง — รอวิศวกรตรวจและลงนาม (NOT FOR ISSUE)</text>`);
    push(`</g>`);

    // Section D: Standard CAD Title Block
    cy = 652;
    const tbH = 156;
    const verStr = _rpGetVersion();
    const projTitle = _rpGetProjectTitle();
    push(`<g id="rp2d-titleblock">`);
    push(`<rect x="${px0}" y="${cy}" width="${pw}" height="${tbH}" rx="3" fill="#ffffff" stroke="#0f172a" stroke-width="1.6"/>`);
    push(`<line x1="${px0}" y1="${cy + 36}" x2="${px0 + pw}" y2="${cy + 36}" stroke="#0f172a" stroke-width="1"/>`);
    push(`<line x1="${px0}" y1="${cy + 92}" x2="${px0 + pw}" y2="${cy + 92}" stroke="#0f172a" stroke-width="1"/>`);
    push(`<line x1="${px0}" y1="${cy + 124}" x2="${px0 + pw}" y2="${cy + 124}" stroke="#0f172a" stroke-width="1"/>`);
    push(`<line x1="${px0 + 148}" y1="${cy + 92}" x2="${px0 + 148}" y2="${cy + tbH}" stroke="#0f172a" stroke-width="1"/>`);

    push(`<text x="${px0 + 10}" y="${cy + 14}" font-size="8" font-weight="700" fill="#64748b">PROJECT / โครงการ</text>`);
    push(`<text x="${px0 + 10}" y="${cy + 29}" font-size="10.5" font-weight="800" fill="#0f172a">${_rpEsc(projTitle.slice(0, 34))}</text>`);

    push(`<text x="${px0 + 10}" y="${cy + 50}" font-size="8" font-weight="700" fill="#64748b">DRAWING TITLE / ชื่อแบบ</text>`);
    push(`<text x="${px0 + 10}" y="${cy + 67}" font-size="11.5" font-weight="800" fill="#0f172a">แปลนโครงสร้างหลังคา</text>`);
    push(`<text x="${px0 + 10}" y="${cy + 83}" font-size="9.5" font-weight="700" fill="#1d4ed8">(ROOF FRAMING PLAN — ${_rpEsc(cfg.roofType.toUpperCase())})</text>`);

    push(`<text x="${px0 + 10}" y="${cy + 105}" font-size="8" font-weight="700" fill="#64748b">SCALE</text>`);
    push(`<text x="${px0 + 10}" y="${cy + 118}" font-size="10" font-weight="800" fill="#0f172a">NTS (A3 Landscape)</text>`);
    push(`<text x="${px0 + 158}" y="${cy + 105}" font-size="8" font-weight="700" fill="#64748b">DWG NO.</text>`);
    push(`<text x="${px0 + 158}" y="${cy + 118}" font-size="11.5" font-weight="800" fill="#0f172a">S-RF01</text>`);

    push(`<text x="${px0 + 10}" y="${cy + 137}" font-size="8" font-weight="700" fill="#64748b">SOFTWARE</text>`);
    push(`<text x="${px0 + 10}" y="${cy + 150}" font-size="9.5" font-weight="800" fill="#0f172a">RC Plan Pro ${_rpEsc(verStr)}</text>`);
    push(`<text x="${px0 + 158}" y="${cy + 137}" font-size="8" font-weight="700" fill="#64748b">STATUS</text>`);
    push(`<text x="${px0 + 158}" y="${cy + 150}" font-size="9.2" font-weight="800" fill="#b91c1c">NOT FOR ISSUE</text>`);
    push(`</g>`);

    push(`</svg>`);
    return parts.join('\n');
  }

  // ===========================================================================
  // MODAL CONTROLLER (#rp2d-modal)
  // ===========================================================================
  function _rp2dSyncTypeButtons() {
    const rt = (typeof roofSteelState !== 'undefined' && roofSteelState.roofType) || 'gable';
    ['gable', 'hip', 'monopitch'].forEach((t) => {
      const btn = document.getElementById(`rp2d-type-${t}`);
      if (!btn) return;
      if (t === rt) {
        btn.className = 'px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-black text-xs shadow transition';
      } else {
        btn.className = 'px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs border border-slate-700 transition';
      }
    });
  }

  function rp2dRender() {
    const wrap = document.getElementById('rp2d-svg-wrap');
    if (!wrap) return;
    const chkPurlins = document.getElementById('rp2d-chk-purlins');
    const chkLabels = document.getElementById('rp2d-chk-labels');
    const showPurlins = chkPurlins ? !!chkPurlins.checked : true;
    const showLabels = chkLabels ? !!chkLabels.checked : true;

    _rp2dSyncTypeButtons();
    wrap.innerHTML = renderRoofPlan2DSVG({ showPurlins, showLabels });
  }

  function openRoofPlan2DModal() {
    if (typeof closeRoofSteelModal === 'function') {
      const rsModal = document.getElementById('rs-modal');
      if (rsModal && !rsModal.classList.contains('hidden')) closeRoofSteelModal();
    }
    const modal = document.getElementById('rp2d-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    rp2dRender();
  }

  function closeRoofPlan2DModal() {
    const modal = document.getElementById('rp2d-modal');
    if (modal) modal.classList.add('hidden');
  }

  function rp2dSetRoofType(type) {
    if (typeof rsSetRoofType === 'function') {
      rsSetRoofType(type);
    } else if (typeof roofSteelState !== 'undefined') {
      roofSteelState.roofType = type;
    }
    rp2dRender();
  }

  function rp2dExportSVG() {
    const chkPurlins = document.getElementById('rp2d-chk-purlins');
    const chkLabels = document.getElementById('rp2d-chk-labels');
    const svgStr = renderRoofPlan2DSVG({
      showPurlins: chkPurlins ? !!chkPurlins.checked : true,
      showLabels: chkLabels ? !!chkLabels.checked : true
    });
    const rt = (typeof roofSteelState !== 'undefined' && roofSteelState.roofType) || 'gable';
    const filename = `roof-plan-2d-${rt}.svg`;
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, filename, bytes: svgStr.length };
  }

  function rp2dPrintSVG() {
    const chkPurlins = document.getElementById('rp2d-chk-purlins');
    const chkLabels = document.getElementById('rp2d-chk-labels');
    const svgStr = renderRoofPlan2DSVG({
      showPurlins: chkPurlins ? !!chkPurlins.checked : true,
      showLabels: chkLabels ? !!chkLabels.checked : true
    });
    const w = window.open('', '_blank', 'width=1240,height=880');
    if (!w) return false;
    w.document.open();
    w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/><title>แปลนโครงสร้างหลังคา 2D (S-RF01)</title><style>@page{size:A3 landscape;margin:6mm;}body{margin:0;background:#fff;display:flex;align-items:center;justify-content:center;}svg{width:100%;height:auto;max-height:100vh;}</style></head><body>${svgStr}<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`);
    w.document.close();
    return true;
  }

  function rp2dJumpToEditSections() {
    closeRoofPlan2DModal();
    if (typeof openRoofSteelModal === 'function') openRoofSteelModal();
  }

  // Expose classic globals
  global.renderRoofPlan2DSVG = renderRoofPlan2DSVG;
  global.openRoofPlan2DModal = openRoofPlan2DModal;
  global.closeRoofPlan2DModal = closeRoofPlan2DModal;
  global.rp2dRender = rp2dRender;
  global.rp2dSetRoofType = rp2dSetRoofType;
  global.rp2dExportSVG = rp2dExportSVG;
  global.rp2dPrintSVG = rp2dPrintSVG;
  global.rp2dJumpToEditSections = rp2dJumpToEditSections;
})(window);
